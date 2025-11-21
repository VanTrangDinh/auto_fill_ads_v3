// Script to download SheetJS library
const https = require('https');
const fs = require('fs');
const path = require('path');

const SHEETJS_URL = 'https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js';
const OUTPUT_DIR = path.join(__dirname, '..', 'libs');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'xlsx.full.min.js');

// Create libs directory if it doesn't exist
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

console.log('Downloading SheetJS library...');

https.get(SHEETJS_URL, (response) => {
  if (response.statusCode !== 200) {
    console.error(`Failed to download: ${response.statusCode}`);
    process.exit(1);
  }

  const fileStream = fs.createWriteStream(OUTPUT_FILE);
  response.pipe(fileStream);

  fileStream.on('finish', () => {
    fileStream.close();
    console.log(`✓ SheetJS library downloaded to ${OUTPUT_FILE}`);
  });
}).on('error', (err) => {
  console.error('Error downloading SheetJS:', err);
  process.exit(1);
});


