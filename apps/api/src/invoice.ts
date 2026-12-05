// Invoice PDF for a paid order (A4). The logo is drawn as vectors, matching the site's brand mark.
import PDFDocument from "pdfkit";
import { config } from "./config.js";
import type { Order } from "./orders.js";

const NAVY = "#100b36";
const INK = "#17113e";
const MUTED = "#6a6a7d";
const LINE = "#e4e2f5";
const PURPLE = "#5944eb";
const GOLD = "#f5c542";
const ORANGE = "#FF9808";
const GREEN = "#15803d";

// The built-in PDF fonts only cover Latin-1.
const t = (s: unknown) => String(s ?? "").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "-");

function countryName(code: string) {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

function drawLogo(doc: PDFKit.PDFDocument, x: number, y: number) {
  // Planet with an orbit and a satellite (44x44 units, scaled).
  doc.save().translate(x, y).scale(1.15).rotate(-24, { origin: [22, 22] });
  doc.path("M3 22a19 7 0 0 1 38 0").lineWidth(1.6).strokeOpacity(0.35).stroke("#ffffff");
  const planet = doc.radialGradient(19, 18, 0, 22, 22, 9).stop(0, "#ffffff").stop(1, "#b9b4e6");
  doc.circle(22, 22, 8.5).fill(planet);
  doc.path("M41 22a19 7 0 0 1 -38 0").lineWidth(1.6).strokeOpacity(1).stroke("#ffffff");
  doc.circle(31.5, 28.1, 2.6).fill(ORANGE);
  doc.restore();

  // Wordmark: DATA I MPLUS, the I drawn as a signal tower like on the site.
  const wx = x + 62;
  const wy = y + 10;
  doc.font("Helvetica-Bold").fontSize(19).fillColor("#ffffff").text("DATA", wx, wy, { characterSpacing: 3.2, lineBreak: false });
  const afterData = wx + doc.widthOfString("DATA", { characterSpacing: 3.2 }) - 2;
  doc.save().translate(afterData, wy - 3).scale(0.95);
  doc.path("M12 6v18M12 8l-4.4 16M12 8l4.4 16M9.4 17.6h5.2M8.5 21h7").lineWidth(2).lineCap("round").lineJoin("round").stroke("#ffffff");
  doc.path("M7.2 2.4a6 6 0 0 0 0 7.2M16.8 2.4a6 6 0 0 1 0 7.2").lineWidth(1.6).stroke(GOLD);
  doc.circle(12, 6, 2).fill(GOLD);
  doc.restore();
  const afterI = afterData + 21;
  doc.fillColor("#ffffff").text("M", afterI, wy, { characterSpacing: 3.2, lineBreak: false });
  doc.fillColor(GOLD).text("PLUS", afterI + doc.widthOfString("M", { characterSpacing: 3.2 }), wy, { characterSpacing: 3.2, lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#ffffff").text("OFFICIAL RESELLER", wx, wy + 27, { characterSpacing: 1.6, lineBreak: false });
}

export function invoicePdf(o: Order): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: `Invoice ${o.invoiceNumber}`, Author: config.invoiceCompany } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res, rej) => { doc.on("end", () => res(Buffer.concat(chunks))); doc.on("error", rej); });

  const W = doc.page.width;
  const M = 48;

  // Header band
  doc.rect(0, 0, W, 118).fill(NAVY);
  doc.rect(0, 118, W, 4).fill(PURPLE);
  drawLogo(doc, M, 34);
  doc.font("Helvetica-Bold").fontSize(26).fillColor("#ffffff").text("INVOICE", 0, 38, { width: W - M, align: "right" });
  doc.font("Helvetica").fontSize(10).fillColor("#c9c4f0").text(t(o.invoiceNumber), 0, 72, { width: W - M, align: "right" });

  // Meta + parties
  let y = 150;
  const col2 = W / 2 + 10;
  const label = (s: string, x: number, yy: number) => doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED).text(s.toUpperCase(), x, yy, { characterSpacing: 0.8 });
  const value = (s: string, x: number, yy: number, w = 230) => doc.font("Helvetica").fontSize(10.5).fillColor(INK).text(t(s), x, yy, { width: w });

  label("Billed to", M, y);
  value(o.customer?.name || "Customer", M, y + 14);
  if (o.customer?.email) doc.font("Helvetica").fontSize(9.5).fillColor(MUTED).text(t(o.customer.email), M, y + 29, { width: 230 });

  label("From", col2, y);
  value(config.invoiceCompany, col2, y + 14);
  doc.font("Helvetica").fontSize(9.5).fillColor(MUTED).text(t([config.invoiceDetails, config.invoiceEmail].filter(Boolean).join("\n")), col2, y + 29, { width: W - col2 - M });

  y = 236;
  doc.roundedRect(M, y, W - 2 * M, 58, 8).fill("#f6f5ff");
  const cells: [string, string][] = [["Invoice no.", o.invoiceNumber ?? "-"], ["Order ID", o.id], ["Order date", day(o.createdAt)], ["Paid on", day(o.paidAt)]];
  const cw = (W - 2 * M) / cells.length;
  cells.forEach(([k, v], i) => {
    label(k, M + 16 + i * cw, y + 14);
    doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(t(v), M + 16 + i * cw, y + 30, { width: cw - 20 });
  });

  // Line items
  y = 324;
  const cols = [
    { h: "Description", x: M, w: 250, align: "left" as const },
    { h: "Qty", x: M + 250, w: 50, align: "right" as const },
    { h: "Traffic", x: M + 300, w: 70, align: "right" as const },
    { h: "Price / GB", x: M + 370, w: 65, align: "right" as const },
    { h: "Amount", x: M + 435, w: W - 2 * M - 435, align: "right" as const },
  ];
  cols.forEach((c) => doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED).text(c.h.toUpperCase(), c.x, y, { width: c.w, align: c.align, characterSpacing: 0.8 }));
  doc.moveTo(M, y + 16).lineTo(W - M, y + 16).lineWidth(1).stroke(LINE);

  const where = o.city || o.state ? `${o.city ?? o.state}, ${countryName(o.country ?? "")}` : o.country ? countryName(o.country) : "Any country";
  const pkgLabel = o.packageId === "custom" ? "Custom amount" : `Package ${o.packageId}`;
  y += 28;
  doc.font("Helvetica-Bold").fontSize(10.5).fillColor(INK).text(t(`${o.productName} proxy traffic`), cols[0].x, y, { width: cols[0].w });
  doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(t(`${pkgLabel} · Location: ${where} · Valid ${o.validDays} days`), cols[0].x, y + 15, { width: cols[0].w });
  const row = [String(o.quantity ?? 1), `${o.gb} GB`, money(o.pricePerGb), money(o.total)];
  row.forEach((v, i) => doc.font("Helvetica").fontSize(10.5).fillColor(INK).text(v, cols[i + 1].x, y, { width: cols[i + 1].w, align: "right" }));
  y += 42;
  if (o.bonusGb) {
    doc.font("Helvetica").fontSize(10).fillColor(INK).text("Bonus traffic", cols[0].x, y, { width: cols[0].w });
    doc.text(`${o.bonusGb} GB`, cols[2].x, y, { width: cols[2].w, align: "right" });
    doc.fillColor(GREEN).text("Free", cols[4].x, y, { width: cols[4].w, align: "right" });
    y += 26;
  }
  doc.moveTo(M, y).lineTo(W - M, y).lineWidth(1).stroke(LINE);

  // Totals
  y += 16;
  const tx = W - M - 220;
  doc.font("Helvetica").fontSize(10).fillColor(MUTED).text("Subtotal", tx, y, { width: 120 });
  doc.fillColor(INK).text(money(o.total), tx + 120, y, { width: 100, align: "right" });
  y += 24;
  doc.roundedRect(tx - 12, y - 8, 232, 40, 8).fill(NAVY);
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#ffffff").text("Total paid", tx, y + 6, { width: 120 });
  doc.fontSize(15).fillColor(GOLD).text(money(o.total), tx + 90, y + 3, { width: 118, align: "right" });

  // PAID stamp
  doc.save().rotate(-12, { origin: [M + 90, y + 10] });
  doc.roundedRect(M + 20, y - 10, 140, 44, 6).lineWidth(2.5).stroke(GREEN);
  doc.font("Helvetica-Bold").fontSize(24).fillColor(GREEN).text("PAID", M + 20, y + 1, { width: 140, align: "center", characterSpacing: 4 });
  doc.restore();

  // Access code
  y += 80;
  doc.roundedRect(M, y, W - 2 * M, 74, 10).lineWidth(1.5).dash(4, { space: 3 }).stroke(PURPLE).undash();
  label("Your payment code", M + 20, y + 16);
  doc.font("Courier-Bold").fontSize(24).fillColor(PURPLE).text(t(o.paymentCode ?? "-"), M + 20, y + 32, { characterSpacing: 3, lineBreak: false });
  doc.font("Helvetica").fontSize(9).fillColor(MUTED).text("Keep this code. Quote it with your order ID when you contact support.", M + 300, y + 22, { width: W - 2 * M - 320 });

  // Footer
  const fy = doc.page.height - 70;
  doc.moveTo(M, fy).lineTo(W - M, fy).lineWidth(1).stroke(LINE);
  doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text("Thank you for your purchase!", M, fy + 16);
  doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(t(`${config.invoiceCompany} · ${config.siteUrl.replace(/^https?:\/\//, "")}`), M, fy + 32);
  doc.text(t(`Generated ${day(new Date().toISOString())}`), 0, fy + 32, { width: W - M, align: "right" });

  doc.end();
  return done;
}
