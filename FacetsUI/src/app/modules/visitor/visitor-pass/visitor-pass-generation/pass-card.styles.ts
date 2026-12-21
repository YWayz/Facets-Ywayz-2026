/**
 * The printed counter pass (visitor badge), 92 x 140 mm. One stylesheet, used by the on-screen preview and by the print window, so what
 * is previewed is what is printed. Millimetres and points: it prints at true size, as a sharp vector page (not a picture).
 */
export const PASS_CARD_CSS = `
.pc-badge{width:92mm;height:140mm;background:#fff;border:1px solid #c9d2df;border-radius:3mm;overflow:hidden;position:relative;display:flex;flex-direction:column;box-sizing:border-box;font-family:'Jost','Segoe UI',Arial,sans-serif;color:#1c1c1c;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pc-badge *{box-sizing:border-box}
.pc-head{background:#0B2240;color:#fff;height:22mm;padding:0 6mm;display:flex;align-items:center;justify-content:space-between;border-bottom:1.2mm solid var(--band,#3369AF);flex:0 0 auto}
.pc-head img{height:11mm;width:auto}
.pc-day{text-align:right}
.pc-day small{display:block;font-size:6.5pt;letter-spacing:.2em;color:#56B4E9}
.pc-day b{font-size:11pt;font-weight:500;letter-spacing:.06em}
.pc-mid{display:flex;gap:4mm;padding:5mm 6mm 2mm;align-items:flex-start;flex:0 0 auto}
.pc-photo{width:28mm;height:37mm;border:.3mm solid #c9d2df;border-radius:1.5mm;overflow:hidden;flex:0 0 auto;background:#dfe6f0}
.pc-photo img,.pc-photo svg{width:100%;height:100%;display:block;object-fit:cover}
.pc-qr{flex:1;text-align:center}
.pc-qrbox{background:#fff;padding:2mm;border:.3mm solid #c9d2df;border-radius:1.5mm;width:42mm;height:42mm;margin:0 auto}
.pc-qrbox qrcode,.pc-qrbox svg,.pc-qrbox canvas,.pc-qrbox img{display:block;width:100%!important;height:100%!important}
.pc-qr small{display:block;margin-top:1mm;font-size:6.5pt;letter-spacing:.12em;color:#5e6b7d;text-transform:uppercase}
.pc-name{padding:3mm 6mm 0;font-family:'Cormorant Garamond',Georgia,serif;font-weight:600;font-size:21pt;line-height:1.05;color:#0B2240;min-height:16mm;display:flex;align-items:flex-end;flex:0 0 auto;overflow-wrap:anywhere}
.pc-name--md{font-size:17pt}
.pc-name--sm{font-size:14pt}
.pc-sub{padding:1mm 6mm 0;font-size:9.5pt;color:#5e6b7d;min-height:5mm;flex:0 0 auto}
.pc-meta{display:flex;gap:6mm;padding:3.5mm 6mm 0;flex:0 0 auto}
.pc-meta div{flex:1;min-width:0}
.pc-meta small{display:block;font-size:6.5pt;letter-spacing:.16em;color:#5e6b7d;text-transform:uppercase}
.pc-meta b{font-size:10pt;font-weight:500;font-family:'DM Mono','Courier New',monospace;overflow-wrap:anywhere}
.pc-band{margin-top:auto;background:var(--band,#3369AF);color:var(--bandText,#fff);text-align:center;font-size:25pt;font-weight:600;letter-spacing:.08em;padding:3.2mm 2mm;line-height:1;text-transform:uppercase;flex:0 0 auto}
.pc-band--long{font-size:19pt}
.pc-foot{display:flex;justify-content:space-between;gap:3mm;padding:2mm 6mm;background:#f1f4f8;font-family:'DM Mono','Courier New',monospace;font-size:6.5pt;color:#5e6b7d;flex:0 0 auto}
`;

/** Extra rules for the print window only: the page is exactly the badge. */
export const PASS_PRINT_PAGE_CSS = `
@page{size:92mm 140mm;margin:0}
html,body{margin:0;padding:0;background:#fff}
.pc-badge{border:0;border-radius:0}
`;
