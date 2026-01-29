import PDFDocument from 'pdfkit';
import { convert } from 'html-to-text';

const MARGIN = 50;
const PAGE_WIDTH_PTS = 595; // A4 width
const CONTENT_WIDTH = PAGE_WIDTH_PTS - 2 * MARGIN;
const FONT_TITLE_SIZE = 22;
const FONT_META_SIZE = 9;
const FONT_BODY_SIZE = 11;
const LINE_GAP = 2;
const PARAGRAPH_GAP = 8;

const HTML_TO_TEXT_OPTIONS = { wordwrap: 100 };


function htmlToPlainText(html) {
	if (!html || typeof html !== 'string') return '';
	try {
		return convert(html, HTML_TO_TEXT_OPTIONS).trim();
	} catch {
		return String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
	}
}

function formatDateForPdf(d) {
	if (!d) return '';
	const opts = { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
	return new Date(d).toLocaleString('en-US', opts);
}


export function buildArticlePdf(article, authorEmail = null) {
	return new Promise((resolve, reject) => {
		const doc = new PDFDocument({ margin: MARGIN, size: 'A4' });
		const chunks = [];
		doc.on('data', (chunk) => chunks.push(chunk));
		doc.on('end', () => resolve(Buffer.concat(chunks)));
		doc.on('error', reject);

		const title = article.title || 'Untitled';
		const contentText = htmlToPlainText(article.content || '');
		const createdAt = formatDateForPdf(article.createdAt);
		const updatedAt = formatDateForPdf(article.updatedAt);

		doc.fontSize(FONT_TITLE_SIZE).font('Helvetica-Bold').text(title, { align: 'left', width: CONTENT_WIDTH });
		doc.moveDown(1);

		doc.fontSize(FONT_META_SIZE).font('Helvetica').fillColor('#555');
		const metaParts = [];
		if (authorEmail) metaParts.push(`Author: ${authorEmail}`);
		if (createdAt) metaParts.push(`Created: ${createdAt}`);
		if (updatedAt) metaParts.push(`Updated: ${updatedAt}`);
		if (metaParts.length > 0) {
			doc.text(metaParts.join('  •  '), { width: CONTENT_WIDTH });
			doc.moveDown(1.5);
		}
		doc.fillColor('#000');

		const y = doc.y;
		doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_WIDTH, y).stroke();
		doc.moveDown(1.5);

		doc.fontSize(FONT_BODY_SIZE).font('Helvetica');
		doc.text(contentText, {
			align: 'left',
			width: CONTENT_WIDTH,
			lineGap: LINE_GAP,
			paragraphGap: PARAGRAPH_GAP
		});

		doc.end();
	});
}
