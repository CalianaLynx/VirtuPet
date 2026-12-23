/* =====================================================================
   14c. MOMENT CARD: a journal photo and its line as one picture, ready for a family chat
   ===================================================================== */
const CARD = { w: 1080, link: 'https://calianalynx.github.io/VirtuPet/' }; let card = null; // { e, file, url, text }
const loadPic = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const wrapText = (g, text, w) => { const out = ['']; for (const word of text.split(' ')) { const t = out[out.length - 1] ? out[out.length - 1] + ' ' + word : word; if (g.measureText(t).width > w && out[out.length - 1]) out.push(word); else out[out.length - 1] = t; } return out; };
async function drawCard(e) {
  const pic = await loadPic(album[e.p]), W = CARD.w, pad = 54, F = getComputedStyle(document.body).fontFamily, c = document.createElement('canvas'), g = c.getContext('2d'), pw = W - pad * 2, ph = Math.round(pw * pic.height / pic.width), line = 62, font = s => `${s} ${F}`;
  g.font = font('700 46px'); const rows = wrapText(g, phrase(e), pw - 16), H = pad + ph + 54 + rows.length * line + 40 + 92 + 36; c.width = W; c.height = H;
  const round = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  g.fillStyle = '#f8fafc'; g.fillRect(0, 0, W, H); g.save(); round(pad, pad, pw, ph, 34); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(pic, pad, pad, pw, ph); g.restore(); round(pad, pad, pw, ph, 34); g.lineWidth = 7; g.strokeStyle = '#1e293b'; g.stroke();
  g.fillStyle = '#1e293b'; g.font = font('700 46px'); g.textBaseline = 'alphabetic'; let y = pad + ph + 54 + 36; for (const r of rows) { g.fillText(r, pad + 8, y); y += line; }
  y += 26; g.fillStyle = '#fde68a'; const who = `${S.name}, ${ageLong(e.a + .004)}`; g.font = font('800 36px'); const ww = Math.min(pw - 260, g.measureText(who).width + 56); round(pad + 3, y - 30, ww, 72, 36); g.fill(); g.lineWidth = 5; g.stroke(); g.fillStyle = '#1e293b'; g.fillText(who, pad + 31, y + 19, ww - 56); g.textAlign = 'right'; g.fillStyle = '#475569'; g.font = font('700 32px'); g.fillText('VirtuPet', W - pad - 8, y + 18);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .92)); return new File([blob], `virtupet-${S.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'husky'}.jpg`, { type: 'image/jpeg' });
}
/* the picture is made first and shared on a second tap: iPhones only open the share sheet straight from a tap */
async function openCard(e) { try { const file = await drawCard(e); if (card) URL.revokeObjectURL(card.url); card = { e, file, url: URL.createObjectURL(file) }; openSheet('card'); } catch (err) { const n = $('sheet').querySelector('header h2'); if (n) n.textContent = L('That photo could not be opened', 'Foto itu tidak bisa dibuka'); } }
function saveCard() { const a = el('a', { href: card.url, download: card.file.name }); document.body.append(a); a.click(); a.remove(); }
function cardSheet() {
  const data = { files: [card.file], text: L(`${S.name}, my Husky in VirtuPet: ${CARD.link}`, `${S.name}, Husky-ku di VirtuPet: ${CARD.link}`) }, can = !!(navigator.canShare && navigator.canShare({ files: [card.file] })), msg = el('p', { role: 'status' }, can ? '' : L('This browser cannot share pictures directly. Save it, then send it from your gallery.', 'Browser ini belum bisa membagikan gambar langsung. Simpan dulu, lalu kirim dari galeri.'));
  return [head(L('A moment to share', 'Momen untuk dibagikan')), el('img', { src: card.url, alt: phrase(card.e) }), ...(can ? [el('button', { class: 'go', id: 'sendcard', on: async () => { try { await navigator.share(data); } catch (e) { if (e.name !== 'AbortError') msg.textContent = L('Sharing did not work. Save the picture and send it from your gallery.', 'Belum berhasil dibagikan. Simpan gambarnya, lalu kirim dari galeri.'); } } }, L('Send to WhatsApp or another app', 'Kirim ke WhatsApp atau app lain'))] : []), el('button', { class: 'wide', id: 'savecard', on: saveCard }, L('Save picture', 'Simpan gambar')), msg, el('button', { class: 'wide', on: () => openJournal('story') }, L('Back to the journal', 'Kembali ke jurnal'))];
}
