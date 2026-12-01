'use strict';
const HOME = 'streamlane://home';
function webURL(value) {
  try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; }
}
function address(value) {
  const input = String(value || '').trim().slice(0, 8192);
  if (!input || input === HOME) return HOME;
  if (/^[a-z][a-z0-9+.-]*:/i.test(input) && !/^(localhost|\d{1,3}(?:\.\d{1,3}){3}):\d/i.test(input)) {
    const result = webURL(input);
    if (!result) throw new Error('Only http and https addresses are supported.');
    return result;
  }
  if (!/\s/.test(input) && (/^(localhost|127\.0\.0\.1)(:\d+)?([/?#]|$)/.test(input))) return 'http://' + input;
  if (!/\s/.test(input) && /^[^/]+\.[^/]+/.test(input)) {
    const result = webURL('https://' + input);
    if (result) return result;
  }
  return 'https://www.google.com/search?q=' + encodeURIComponent(input);
}
function host(value) { try { return new URL(value).hostname; } catch { return ''; } }
function youtubeHost(value) { return /(^|\.)youtube\.com$/.test(host(value)) || /(^|\.)youtube-nocookie\.com$/.test(host(value)); }
function number(value, min, max, fallback = min) { return Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback; }
function mediaCommand(action, value) {
  if (!['toggle','seek','relative','volume','rate','mute','loop'].includes(action)) throw new Error('Unknown media control.');
  const ranges={seek:[0,1e9],relative:[-60,60],volume:[0,1],rate:[0.25,4]};
  return { action, value: ranges[action] ? number(value,...ranges[action]) : undefined };
}
module.exports={HOME,webURL,address,host,youtubeHost,number,mediaCommand};
