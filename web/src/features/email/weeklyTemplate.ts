import type { WeeklyDocument } from './weeklyIssue'

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => entities[char])

export function renderWeeklyHtml(document: WeeklyDocument): string {
  const { lang, title, period, notices, summaryHeading, metrics, context, sourceHeading, metadata, links } = document
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>${escapeHtml(title)}</title>
  <style>
    @media (max-width: 440px) { .weekly-inset { padding-left: 16px !important; padding-right: 16px !important; } }
    a:focus-visible { outline: 3px solid #2763a3; outline-offset: 3px; }
  </style>
</head>
<body style="margin:0;background:#fff;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;color:#172033;line-height:1.5;overflow-wrap:anywhere;word-break:break-word;">
  <main style="max-width:680px;margin:0 auto;background:#fff;">
    <div class="weekly-inset" style="padding:24px 32px 26px;background:#17365d;color:#fff;border-top:4px solid #7db7f3;">
      <p style="margin:0 0 5px;font-size:14px;color:#dbeafe;">UTSC</p>
      <h1 style="margin:0 0 8px;font-size:30px;line-height:1.15;font-weight:700;">${escapeHtml(title)}</h1>
      <p style="margin:0;color:#dbeafe;font-size:15px;">${escapeHtml(period)}</p>
    </div>
    <div class="weekly-inset" style="padding:12px 32px;background:#edf5ff;border-bottom:1px solid #d9e7f5;color:#234c80;font-size:14px;">
      ${notices.map((notice, index) => `<p style="margin:0;${index ? '' : 'font-weight:650;'}">${escapeHtml(notice)}</p>`).join('\n      ')}
    </div>
    <section class="weekly-inset" style="padding:22px 32px 18px;">
      <h2 style="margin:0 0 12px;color:#17365d;font-size:20px;line-height:1.3;">${escapeHtml(summaryHeading)}</h2>
      ${metrics.length ? `<table role="presentation" width="100%" style="width:100%;table-layout:fixed;border-collapse:collapse;background:#f1f5fa;border:1px solid #dde6f2;margin:0 0 12px;">
        <tr>${metrics.map(({ label, value }) => `<td width="50%" style="vertical-align:top;padding:12px;border:1px solid #dde6f2;">
          <strong style="display:block;font-size:25px;line-height:1.2;color:#17365d;">${escapeHtml(value)}</strong>
          <span style="color:#324760;font-size:14px;">${escapeHtml(label)}</span>
        </td>`).join('')}</tr>
      </table>` : ''}
      ${context.map(line => `<p style="margin:7px 0 0;font-size:14px;color:#34465b;">${escapeHtml(line)}</p>`).join('\n      ')}
    </section>
    <footer class="weekly-inset" style="padding:18px 32px 22px;background:#f7f9fc;border-top:1px solid #dde6f2;font-size:14px;">
      <h2 style="margin:0 0 9px;color:#17365d;font-size:16px;">${escapeHtml(sourceHeading)}</h2>
      <dl style="margin:0 0 14px;">
        ${metadata.map(({ label, value }) => `<div style="margin:0 0 4px;"><dt style="display:inline;font-weight:650;">${escapeHtml(label)}</dt><dd style="display:inline;margin:0;color:#34465b;"> · ${escapeHtml(value)}</dd></div>`).join('\n        ')}
      </dl>
      ${links.map(({ label, href }) => `<a style="display:inline-block;margin:0 12px 0 0;padding:6px 0;color:#1a5092;font-weight:650;text-decoration:underline;" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`).join('\n      ')}
    </footer>
  </main>
</body>
</html>`
}

export function renderWeeklyText(document: WeeklyDocument): string {
  const { title, period, notices, summaryHeading, metrics, context, sourceHeading, metadata, links } = document
  return [
    'UTSC',
    title,
    period,
    '',
    ...notices,
    '',
    summaryHeading,
    ...metrics.map(({ label, value }) => `${label} · ${value}`),
    ...context,
    '',
    sourceHeading,
    ...metadata.map(({ label, value }) => `${label} · ${value}`),
    '',
    ...links.map(({ label, href }) => `${label}\n${href}`),
    '',
  ].join('\n')
}
