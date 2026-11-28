'use strict';
/*
 * التحقق عبر Windows Hello (بصمة/وجه/PIN/كلمة مرور الحساب) باستدعاء UserConsentVerifier من PowerShell.
 * على غير ويندوز، أو إن لم يكن Hello مُعدًّا، تُرجَع حالة تُعالَج بالرجوع إلى كلمة المرور الرئيسية.
 */
const { spawn } = require('child_process');

const PRELUDE = "$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Runtime.WindowsRuntime;" +
  '[void][Windows.Security.Credentials.UI.UserConsentVerifier,Windows.Security.Credentials.UI,ContentType=WindowsRuntime];' +
  "$g=([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0];" +
  'function Await($op,$t){$x=$g.MakeGenericMethod($t).Invoke($null,@($op));$x.Wait(-1)|Out-Null;$x.Result};';

function run(script, timeoutMs, spawnFn = spawn, platform = process.platform) {
  return new Promise((resolve) => {
    if (platform !== 'win32') return resolve('Unsupported');
    let out = ''; let done = false; let child;
    const fin = (v) => { if (!done) { done = true; clearTimeout(tm); resolve(v); } };
    const tm = setTimeout(() => { try { child && child.kill(); } catch { /* تجاهل */ } fin('Timeout'); }, timeoutMs);
    try {
      const b64 = Buffer.from(PRELUDE + script, 'utf16le').toString('base64');
      child = spawnFn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', b64], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      child.stdout.on('data', (d) => { out += d; });
      child.on('error', () => fin('Unsupported'));
      child.on('close', () => fin(parse(out)));
    } catch { fin('Unsupported'); }
  });
}

const KNOWN = ['Available', 'DeviceNotPresent', 'NotConfiguredForUser', 'DisabledByPolicy', 'DeviceBusy', 'Verified', 'RetriesExhausted', 'Canceled'];
function parse(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const last = lines[lines.length - 1] || '';
  return KNOWN.includes(last) ? last : 'Error';
}

const availability = (o = {}) => run("Await ([Windows.Security.Credentials.UI.UserConsentVerifier]::CheckAvailabilityAsync()) ([Windows.Security.Credentials.UI.UserConsentVerifierAvailability])", 20000, o.spawn, o.platform);
const verify = (message, o = {}) => {
  const safe = String(message || 'Safar').replace(/'/g, "''");
  return run(`Await ([Windows.Security.Credentials.UI.UserConsentVerifier]::RequestVerificationAsync('${safe}')) ([Windows.Security.Credentials.UI.UserConsentVerificationResult])`, 180000, o.spawn, o.platform);
};

module.exports = { availability, verify, parse };
