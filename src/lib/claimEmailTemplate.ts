import { ClaimItem } from '../types';
import { formatGbp, formatPaymentBookDate } from './googlePaymentBookApi';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export type ClaimEmailPayload = {
  claimNumber: string;
  supplierName: string;
  storeName: string;
  invoiceNumber: string;
  invoiceDate: string;
  deliveryDate: string;
  comment: string;
  createdBy: string;
  lines: ClaimItem[];
  totalClaimValue: number;
  bookingValue?: number | null;
  scanValue?: number | null;
};

export function claimEmailSubject(payload: ClaimEmailPayload): string {
  return `Supplier Claim ${payload.claimNumber} — Invoice ${payload.invoiceNumber} — ${payload.storeName}`;
}

export function buildClaimEmailHtml(payload: ClaimEmailPayload): string {
  const rows = payload.lines
    .map(
      (it, i) => `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #e8eef3;color:#64748b;font-size:12px">${i + 1}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e8eef3;font-family:ui-monospace,monospace;font-size:12px">${esc(it.supplierCode || it.itemCode)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e8eef3;font-size:13px;font-weight:600;color:#0f1c2e">${esc(it.description)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e8eef3;text-align:right;font-size:13px">${esc(it.claimQuantity)} ${esc(it.unit || 'pcs')}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e8eef3;font-size:12px">${esc(it.reason || '—')}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e8eef3;font-size:12px;color:#475569">${esc(it.notes || '—')}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e8eef3;text-align:right;font-weight:700;color:#b42318">${esc(formatGbp(it.claimValue))}</td>
        </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#eef2f6;font-family:'Segoe UI',Calibri,Arial,sans-serif;color:#0f1c2e">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef2f6;padding:24px 12px">
    <tr>
      <td align="center">
        <table role="presentation" width="680" cellspacing="0" cellpadding="0" style="max-width:680px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dbe3ec">
          <tr>
            <td style="background:linear-gradient(135deg,#0b3d3a 0%,#0d7a6f 100%);padding:28px 32px">
              <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#b7e4de;font-weight:700">Mieszko Retail Operations</div>
              <div style="font-size:26px;font-weight:800;color:#ffffff;margin-top:6px">Supplier Claim</div>
              <div style="font-size:13px;color:#d7f3ef;margin-top:6px">${esc(payload.claimNumber)} · Invoice ${esc(payload.invoiceNumber)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 32px 8px">
              <p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#334155">
                Dear ${esc(payload.supplierName)} team,
              </p>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#334155">
                Please find below a formal claim from Mieszko Retail regarding goods received at
                <strong>${esc(payload.storeName)}</strong>. Kindly review the reported lines and issue a credit note
                or replacement as appropriate.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4faf9;border:1px solid #d7ebe8;border-radius:12px">
                <tr>
                  <td style="padding:14px 16px;width:25%"><div style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#5b7a76;font-weight:700">Store</div><div style="font-size:14px;font-weight:700;margin-top:4px">${esc(payload.storeName)}</div></td>
                  <td style="padding:14px 16px;width:25%"><div style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#5b7a76;font-weight:700">Supplier</div><div style="font-size:14px;font-weight:700;margin-top:4px">${esc(payload.supplierName)}</div></td>
                  <td style="padding:14px 16px;width:25%"><div style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#5b7a76;font-weight:700">Invoice date</div><div style="font-size:14px;font-weight:700;margin-top:4px">${esc(formatPaymentBookDate(payload.invoiceDate))}</div></td>
                  <td style="padding:14px 16px;width:25%"><div style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#5b7a76;font-weight:700">Delivery date</div><div style="font-size:14px;font-weight:700;margin-top:4px">${esc(formatPaymentBookDate(payload.deliveryDate))}</div></td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 8px">
              <div style="font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#0d7a6f;margin-bottom:10px">Claimed products</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
                <tr style="background:#0f1c2e">
                  <th style="padding:10px 12px;text-align:left;color:#94a3b8;font-size:10px;text-transform:uppercase">#</th>
                  <th style="padding:10px 12px;text-align:left;color:#94a3b8;font-size:10px;text-transform:uppercase">Code</th>
                  <th style="padding:10px 12px;text-align:left;color:#94a3b8;font-size:10px;text-transform:uppercase">Product name</th>
                  <th style="padding:10px 12px;text-align:right;color:#94a3b8;font-size:10px;text-transform:uppercase">Qty</th>
                  <th style="padding:10px 12px;text-align:left;color:#94a3b8;font-size:10px;text-transform:uppercase">Reason</th>
                  <th style="padding:10px 12px;text-align:left;color:#94a3b8;font-size:10px;text-transform:uppercase">Comment</th>
                  <th style="padding:10px 12px;text-align:right;color:#94a3b8;font-size:10px;text-transform:uppercase">Value</th>
                </tr>
                ${rows || `<tr><td colspan="7" style="padding:16px;color:#64748b">No product lines were entered.</td></tr>`}
                <tr style="background:#fff7f6">
                  <td colspan="6" style="padding:12px;text-align:right;font-weight:800;color:#0f1c2e">Total claim value</td>
                  <td style="padding:12px;text-align:right;font-weight:800;color:#b42318;font-size:16px">${esc(formatGbp(payload.totalClaimValue))}</td>
                </tr>
              </table>
            </td>
          </tr>
          ${
            payload.comment
              ? `<tr><td style="padding:8px 32px 8px"><div style="background:#f8fafc;border-left:4px solid #0d7a6f;padding:12px 14px;border-radius:0 10px 10px 0"><div style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;font-weight:700">Additional comment</div><div style="font-size:14px;margin-top:6px;line-height:1.5">${esc(payload.comment)}</div></div></td></tr>`
              : ''
          }
          <tr>
            <td style="padding:16px 32px 28px">
              <p style="margin:0 0 8px;font-size:14px;color:#334155">Please confirm receipt of this claim and advise the credit note number in due course.</p>
              <p style="margin:0;font-size:14px;color:#334155">Kind regards,<br/><strong>${esc(payload.createdBy || 'Mieszko Head Office')}</strong><br/>Mieszko Retail Operations</p>
            </td>
          </tr>
          <tr>
            <td style="background:#f1f5f9;padding:14px 32px;font-size:11px;color:#64748b">
              This email was generated from Mieszko Operations Automation. Claims must be submitted within 48 hours of delivery where applicable.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
