// A test reporter that writes the result as a short page in plain words: what stopped the deploy, and what is worth a look.
// GitHub shows it at the top of the run, which is where "Redeploy site" in the CMS leads.
export default async function* summary(events) {
  let passed = 0;
  const failed = new Map(), warnings = new Set(); // the same mistake on habitrise.in and the preview is one mistake
  for await (const { type, data } of events) {
    if (type === 'test:diagnostic' && data.message.startsWith('⚠ ')) warnings.add(data.message.slice(2));
    if (!/^test:(pass|fail)$/.test(type) || data.details.type === 'suite' || data.skip) continue;
    if (type === 'test:pass') passed++;
    else if (data.details.error.failureType !== 'subtestsFailed') failed.has(data.name) || failed.set(data.name, data.details.error.cause?.message ?? data.details.error.cause ?? data.details.error.message);
  }
  const quote = text => String(text).replace(/\x1b\[[0-9;]*m/g, '').trim().split('\n').slice(0, 20).map(line => `> ${line.trim()}`).join('\n>\n');
  yield failed.size || !passed
    ? `## ❌ Nothing is published: ${failed.size === 1 ? 'a check' : `${failed.size} checks`} failed\nWhat is live now stays as it is. Fix this and try again:\n\n${[...failed].map(([name, why]) => `**${name}**\n${quote(why)}\n`).join('\n')}\n`
    : `## ✅ All ${passed} tests passed\n\n`;
  if (warnings.size) yield `### Worth a look (this didn't stop anything)\n${[...warnings].map(w => `- ${w}`).join('\n')}\n\n`;
}
