const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

// MenuMoney 앱 아이콘 - 해외 메뉴 가격 변환 앱
// 디자인: 코랄 오렌지 배경 + 영수증/메뉴 + 환율 변환 배지
const iconSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#FF7043"/>
      <stop offset="100%" style="stop-color:#E64A19"/>
    </linearGradient>
  </defs>
  <!-- 배경 -->
  <rect width="512" height="512" rx="96" fill="url(#bg)"/>

  <!-- 영수증/메뉴 용지 (톱니 하단) -->
  <path d="M152,72 L360,72 C371,72 380,81 380,92 L380,400 
    L368,388 L356,400 L344,388 L332,400 L320,388 L308,400 
    L296,388 L284,400 L272,388 L260,400 L248,388 L236,400 
    L224,388 L212,400 L200,388 L188,400 L176,388 L164,400 
    L152,388 L140,400 L140,92 C140,81 149,72 160,72 Z" 
    fill="white" opacity="0.95"/>

  <!-- 메뉴 제목줄 -->
  <rect x="180" y="108" width="160" height="14" rx="7" fill="#FF7043" opacity="0.35"/>

  <!-- 구분선 -->
  <line x1="180" y1="140" x2="340" y2="140" stroke="#FFB088" stroke-width="2" opacity="0.5"/>

  <!-- 메뉴 항목 1: 이름 + 가격 -->
  <rect x="180" y="160" width="100" height="11" rx="5.5" fill="#BCAAA4"/>
  <rect x="310" y="160" width="32" height="11" rx="5.5" fill="#FF7043" opacity="0.7"/>

  <!-- 메뉴 항목 2 -->
  <rect x="180" y="192" width="80" height="11" rx="5.5" fill="#BCAAA4"/>
  <rect x="310" y="192" width="28" height="11" rx="5.5" fill="#FF7043" opacity="0.7"/>

  <!-- 메뉴 항목 3 -->
  <rect x="180" y="224" width="110" height="11" rx="5.5" fill="#BCAAA4"/>
  <rect x="310" y="224" width="35" height="11" rx="5.5" fill="#FF7043" opacity="0.7"/>

  <!-- 구분선 -->
  <line x1="180" y1="256" x2="340" y2="256" stroke="#FFB088" stroke-width="1.5" opacity="0.5"/>

  <!-- 메뉴 항목 4 -->
  <rect x="180" y="274" width="90" height="11" rx="5.5" fill="#BCAAA4"/>
  <rect x="310" y="274" width="30" height="11" rx="5.5" fill="#FF7043" opacity="0.7"/>

  <!-- 메뉴 항목 5 -->
  <rect x="180" y="306" width="75" height="11" rx="5.5" fill="#BCAAA4"/>
  <rect x="310" y="306" width="26" height="11" rx="5.5" fill="#FF7043" opacity="0.7"/>

  <!-- 합계줄 -->
  <line x1="180" y1="338" x2="340" y2="338" stroke="#BCAAA4" stroke-width="1.5"/>
  <rect x="180" y="352" width="50" height="13" rx="6.5" fill="#8D6E63"/>
  <rect x="298" y="352" width="44" height="13" rx="6.5" fill="#E64A19"/>

  <!-- 환율 변환 배지 (오른쪽 하단) -->
  <circle cx="370" cy="380" r="64" fill="#E64A19"/>
  <circle cx="370" cy="380" r="56" fill="white"/>

  <!-- 환율 변환 화살표 (상단: 왼→오) -->
  <path d="M342,368 L358,368 L358,362 L370,372 L358,382 L358,376 L342,376 Z" fill="#E64A19"/>
  <!-- 환율 변환 화살표 (하단: 오→왼) -->
  <path d="M398,388 L382,388 L382,382 L370,392 L382,402 L382,396 L398,396 Z" fill="#FF7043"/>
</svg>`;

// Adaptive icon foreground (108dp 기준, 중앙 72dp가 safe zone)
const foregroundSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">
  <!-- 영수증/메뉴 용지 -->
  <path d="M30,18 L70,18 C72.2,18 74,19.8 74,22 L74,86 
    L71.5,84 L69,86 L66.5,84 L64,86 L61.5,84 L59,86 
    L56.5,84 L54,86 L51.5,84 L49,86 L46.5,84 L44,86 
    L41.5,84 L39,86 L36.5,84 L34,86 L34,22 C34,19.8 35.8,18 38,18 Z" 
    fill="white" opacity="0.95"/>

  <!-- 메뉴 제목줄 -->
  <rect x="40" y="26" width="28" height="3" rx="1.5" fill="#FF7043" opacity="0.35"/>

  <!-- 구분선 -->
  <line x1="40" y1="33" x2="68" y2="33" stroke="#FFB088" stroke-width="0.5" opacity="0.5"/>

  <!-- 메뉴 항목들 -->
  <rect x="40" y="37" width="17" height="2.5" rx="1.25" fill="#BCAAA4"/>
  <rect x="62" y="37" width="6" height="2.5" rx="1.25" fill="#FF7043" opacity="0.7"/>

  <rect x="40" y="43" width="14" height="2.5" rx="1.25" fill="#BCAAA4"/>
  <rect x="62" y="43" width="5" height="2.5" rx="1.25" fill="#FF7043" opacity="0.7"/>

  <rect x="40" y="49" width="19" height="2.5" rx="1.25" fill="#BCAAA4"/>
  <rect x="62" y="49" width="7" height="2.5" rx="1.25" fill="#FF7043" opacity="0.7"/>

  <!-- 구분선 -->
  <line x1="40" y1="55" x2="68" y2="55" stroke="#FFB088" stroke-width="0.4" opacity="0.5"/>

  <rect x="40" y="59" width="15" height="2.5" rx="1.25" fill="#BCAAA4"/>
  <rect x="62" y="59" width="5.5" height="2.5" rx="1.25" fill="#FF7043" opacity="0.7"/>

  <rect x="40" y="65" width="13" height="2.5" rx="1.25" fill="#BCAAA4"/>
  <rect x="62" y="65" width="4.5" height="2.5" rx="1.25" fill="#FF7043" opacity="0.7"/>

  <!-- 합계 -->
  <line x1="40" y1="72" x2="68" y2="72" stroke="#BCAAA4" stroke-width="0.4"/>
  <rect x="40" y="75" width="9" height="3" rx="1.5" fill="#8D6E63"/>
  <rect x="60" y="75" width="8" height="3" rx="1.5" fill="#E64A19"/>

  <!-- 환율 변환 배지 -->
  <circle cx="72" cy="80" r="13" fill="#E64A19"/>
  <circle cx="72" cy="80" r="11.5" fill="white"/>

  <!-- 환율 변환 화살표 -->
  <path d="M66,77 L70,77 L70,75 L74,78 L70,81 L70,79 L66,79 Z" fill="#E64A19"/>
  <path d="M78,83 L74,83 L74,81 L70,84 L74,87 L74,85 L78,85 Z" fill="#FF7043"/>
</svg>`;

const resDir = path.join(__dirname, 'android', 'app', 'src', 'main', 'res');

// Android mipmap 사이즈
const iconSizes = [
  { folder: 'mipmap-mdpi', size: 48 },
  { folder: 'mipmap-hdpi', size: 72 },
  { folder: 'mipmap-xhdpi', size: 96 },
  { folder: 'mipmap-xxhdpi', size: 144 },
  { folder: 'mipmap-xxxhdpi', size: 192 },
];

// Adaptive icon foreground 사이즈 (108dp 기반)
const foregroundSizes = [
  { folder: 'mipmap-mdpi', size: 108 },
  { folder: 'mipmap-hdpi', size: 162 },
  { folder: 'mipmap-xhdpi', size: 216 },
  { folder: 'mipmap-xxhdpi', size: 324 },
  { folder: 'mipmap-xxxhdpi', size: 432 },
];

async function generate() {
  console.log('🎨 MenuMoney 앱 아이콘 생성 시작...\n');

  const svgBuffer = Buffer.from(iconSvg);
  const fgBuffer = Buffer.from(foregroundSvg);

  // 일반 아이콘 + 라운드 아이콘
  for (const { folder, size } of iconSizes) {
    const dir = path.join(resDir, folder);
    fs.mkdirSync(dir, { recursive: true });

    // ic_launcher.png
    await sharp(svgBuffer)
      .resize(size, size)
      .png()
      .toFile(path.join(dir, 'ic_launcher.png'));

    // ic_launcher_round.png (원형 마스크)
    const roundMask = Buffer.from(
      `<svg width="${size}" height="${size}"><circle cx="${size/2}" cy="${size/2}" r="${size/2}" fill="white"/></svg>`
    );
    await sharp(svgBuffer)
      .resize(size, size)
      .composite([{ input: roundMask, blend: 'dest-in' }])
      .png()
      .toFile(path.join(dir, 'ic_launcher_round.png'));

    console.log(`  ✓ ${folder}: ${size}x${size}`);
  }

  // Adaptive icon foreground
  for (const { folder, size } of foregroundSizes) {
    const dir = path.join(resDir, folder);
    fs.mkdirSync(dir, { recursive: true });

    await sharp(fgBuffer)
      .resize(size, size)
      .png()
      .toFile(path.join(dir, 'ic_launcher_foreground.png'));

    console.log(`  ✓ ${folder} foreground: ${size}x${size}`);
  }

  console.log('\n✅ 모든 아이콘 생성 완료!');
  console.log(`📁 경로: ${resDir}`);
}

generate().catch(console.error);
