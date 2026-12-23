// Run with Node: node windows-app-audio-smoke.cjs <electron.exe>
// Shared application (659 Hz), another application (1319 Hz) and Lume (1999 Hz)
// play together. Sharing the first one's window must carry only its own tone.
// No microphone, screen pixels, recordings, accounts or network are used.
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');

if (!process.versions.electron) {
  const electron = process.argv[2];
  if (!electron || process.platform !== 'win32') throw new Error('Pass a Windows Electron executable');
  const children = [];
  const launch = (...args) => new Promise((resolve, reject) => {
    const child = spawn(electron, [__filename, ...args], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(child);
    child.stderr.pipe(process.stderr);
    let output = '';
    child.stdout.on('data', data => {
      output += data;
      const text = /^RESULT (.+)$/m.exec(output)?.[1];
      if (text && output.endsWith('\n')) resolve({ text: text.trim() });
    });
    child.once('exit', () => reject(new Error(`${args[0]} exited early`)));
  });
  const stop = code => { clearTimeout(deadline); children.forEach(child => child.kill()); process.exitCode = code; };
  const deadline = setTimeout(() => { console.error('Timed out'); stop(1); }, 40000);
  (async () => {
    const [shared] = await Promise.all([launch('659'), launch('1319')]);
    const { text } = await launch('1999', shared.text);
    console.log(text);
    stop(JSON.parse(text).passed ? 0 : 1);
  })().catch(error => { console.error(error); stop(1); });
} else {
  const { app, BrowserWindow, session } = require('electron');
  const { WindowsScreenAudio } = require('../dist/windowsScreenAudio.js');
  const [frequency, handle] = process.argv.slice(2);
  app.setPath('userData', path.join(os.tmpdir(), `lume-app-audio-${process.pid}`));
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.whenReady().then(async () => {
    session.defaultSession.setPermissionCheckHandler(() => true);
    const window = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
    await window.loadFile(path.join(__dirname, 'audio-smoke.html'));
    await window.webContents.executeJavaScript(`(async () => {
      const context = new AudioContext({ sampleRate: 48000 });
      const tone = context.createOscillator(), gain = context.createGain();
      tone.frequency.value = ${Number(frequency)}; gain.gain.value = 0.02;
      tone.connect(gain).connect(context.destination); tone.start(); await context.resume();
      window.testAudio = { context, tone, gain };
    })()`, true);
    if (!handle) { console.log('RESULT ' + window.getNativeWindowHandle().readBigUInt64LE().toString()); return; }
    const helper = new WindowsScreenAudio(path.join(__dirname, '../resources/native/LumeProcessAudio.exe'), process.pid);
    const measure = async windowHandle => {
      const samples = [];
      const { scope } = await helper.start((_id, pcm) => {
        const data = new Float32Array(pcm.buffer);
        for (let i = 0; i < data.length; i += 2) samples.push(data[i]);
      }, () => {}, windowHandle);
      await new Promise(resolve => setTimeout(resolve, 3000));
      helper.stop();
      const data = samples.slice(24000);
      const band = hz => Math.max(...[-2, -1, 0, 1, 2].map(offset => {
        let re = 0, im = 0;
        data.forEach((value, i) => {
          re += value * Math.cos(2 * Math.PI * (hz + offset) * i / 48000);
          im += value * Math.sin(2 * Math.PI * (hz + offset) * i / 48000);
        });
        return Math.hypot(re, im) * 2 / Math.max(1, data.length);
      }));
      return { scope, frames: data.length, shared: band(659), other: band(1319), lume: band(1999) };
    };
    const application = await measure(handle);
    // Lume's own window cannot be isolated from the call, so it must fall back.
    const own = await measure(window.getNativeWindowHandle().readBigUInt64LE().toString());
    const passed = application.scope === 'application' && application.frames > 48000 && application.shared > 0.0001
      && application.other < application.shared * 0.02 && application.lume < application.shared * 0.02
      && own.scope === 'system';
    console.log('RESULT ' + JSON.stringify({ passed, windows: os.release(), electron: process.versions.electron, application, own }));
  }).catch(error => { console.error(error); app.exit(1); });
}
