'use strict';

// Desenhos das conquistas, provisórios até o dono criar as artes. Arte nova: uma imagem por conquista, com fundo
// transparente e sem moldura, no lugar do desenho em ICON; a moldura e a cor do nível continuam feitas aqui.
const BadgeArt = (() => {
  const O='#071f3d';
  const p=(d,f,x='')=>`<path d="${d}" fill="${f}" ${x}/>`, c=(x,y,r,f,e='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`, r=(x,y,w,h,f,rx=3,e='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${e}/>`, l=(d,s,w=5,e='')=>`<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" ${e}/>`;
  const G='#f6c744',GD='#d18f1b',W='#fff4dc',WD='#d9c9a6',R='#ef5350',RD='#b8323a',B='#5cc3f5',BD='#2a86c9',V='#6fd07f',VD='#379a53',P='#b48cf0',PD='#7a52c4',BR='#a8683a',BRD='#74431f',S1='#dfe8f2',S2='#9db0c6',OR='#ff9a3c',NO='stroke="none"';
  const flame=(x=0,y=0,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})">${p('M50 12C54 30 76 38 76 62A26 26 0 0 1 24 62C24 50 32 44 34 32C42 36 44 42 44 46C52 38 52 24 50 12Z',OR)}${p('M50 46C52 56 63 60 63 70A13 13 0 0 1 37 70C37 60 46 58 50 46Z','#ffe27a',NO)}</g>`;
  const star=(x,y,R1,f)=>{let d='';for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?R1*.46:R1;d+=(i?'L':'M')+(x+q*Math.cos(a)).toFixed(1)+' '+(y+q*Math.sin(a)).toFixed(1)}return p(d+'Z',f)};
  const heart=(f,t='')=>`<g ${t}>${p('M50 82C20 62 14 46 18 34C23 20 41 20 50 35C59 20 77 20 82 34C86 46 80 62 50 82Z',f)}</g>`;
  const sword=(t)=>`<g transform="${t}">${p('M45 10L50 3L55 10V62H45Z',S1)}${p('M50 3L55 10V62H50Z',S2,NO)}${r(34,60,32,8,G)}${r(46,68,8,17,BR)}${c(50,89,5,G)}</g>`;
  const bolt=(f,t='')=>`<g ${t}>${p('M58 8L24 54H46L40 92L76 42H54Z',f)}</g>`;
  const person=(x,y,k,f)=>`<g transform="translate(${x} ${y}) scale(${k})">${p('M-24 40C-24 14 24 14 24 40Z',f)}${c(0,0,14,'#ffd9b0')}</g>`;
  const card=(t,f)=>`<g transform="${t}">${r(32,20,36,56,W,5)}${r(37,26,26,28,f,3,NO)}${r(37,60,26,4,WD,2,NO)}${r(37,67,16,4,WD,2,NO)}</g>`;
  const ICON = {
    chama: flame(),
    foco: r(24,12,52,10,G)+r(24,78,52,10,G)+p('M30 22H70C70 40 56 44 56 50C56 56 70 60 70 78H30C30 60 44 56 44 50C44 44 30 40 30 22Z','#d6f0ff')+p('M37 34H63C60 42 52 45 50 50C48 45 40 42 37 34Z',G,NO)+p('M34 78C36 66 46 66 50 60C54 66 64 66 66 78Z',G,NO),
    maratona: r(43,8,14,11,GD)+r(70,20,12,8,GD,3,'transform="rotate(42 76 24)"')+c(50,54,33,G)+c(50,54,24,W)+p('M50 54V30A24 24 0 0 1 70 67Z',OR,NO)+l('M50 54V36',O,5)+l('M50 54L62 61',O,5)+c(50,54,4,O,NO),
    semana: r(16,20,68,64,W,7)+p('M16 40V27A7 7 0 0 1 23 20H77A7 7 0 0 1 84 27V40Z',R)+l('M32 12V27',O,7)+l('M68 12V27',O,7)+l('M33 61L46 73L69 49',VD,9),
    alvo: c(48,54,34,R)+c(48,54,23,W)+c(48,54,12,R)+l('M48 54L82 20',O,6)+p('M74 28L76 12L84 18L90 24L82 27Z',G),
    sol: p('M24 66A26 26 0 0 1 76 66Z',G)+l('M50 14V26M18 30L27 38M82 30L73 38M8 56H17M92 56H83',G,6)+r(12,66,76,8,BD)+r(24,79,52,7,B),
    lua: p('M62 12A38 38 0 1 0 88 64A32 32 0 0 1 62 12Z','#cfe0ff')+star(74,30,11,G)+star(34,20,6,G)+c(40,58,5,'#a9bfe8',NO)+c(54,74,6,'#a9bfe8',NO),
    volta: l('M76 36A32 32 0 1 0 82 58',O,17)+l('M76 36A32 32 0 1 0 82 58',V,10)+p('M88 14V44H58Z',V)+flame(29,33,.42),
    espada: sword('rotate(45 50 50)'),
    platina: p('M30 8H46L56 36H40Z',B)+p('M70 8H54L44 36H60Z',BD)+c(50,60,29,S1)+c(50,60,22,S2)+star(50,60,17,'#fff'),
    mapa: p('M12 26L36 16L62 26L88 16V74L62 84L36 74L12 84Z',W)+p('M36 16L62 26V84L36 74Z',WD,NO)+l('M22 66C30 50 42 66 48 52C54 40 62 52 68 42',R,4,'stroke-dasharray="1 8"')+p('M74 22C84 22 86 34 74 46C62 34 64 22 74 22Z',R)+c(74,31,4,W,NO),
    trofeu: l('M28 22H14C14 42 24 48 34 50M72 22H86C86 42 76 48 66 50',GD,7)+p('M26 12H74C74 42 66 58 50 58C34 58 26 42 26 12Z',G)+p('M50 12H74C74 42 66 58 50 58Z',GD,NO)+r(44,58,12,14,GD)+r(28,72,44,14,BR)+star(50,32,12,W),
    tempestade: p('M28 52A17 17 0 0 1 28 20A22 22 0 0 1 68 18A17 17 0 0 1 76 52Z',S2)+`<g transform="translate(22 32) scale(.6)">${p('M58 8L24 54H46L40 92L76 42H54Z',G)}</g>`,
    raio: heart('#3d5fb0')+bolt(G,'transform="translate(22 18) scale(.58)"'),
    invicto: p('M50 8L84 20V48C84 70 68 84 50 92C32 84 16 70 16 48V20Z',B)+p('M50 8L84 20V48C84 70 68 84 50 92Z',BD,NO)+star(50,48,22,G),
    fio: heart(R)+p('M50 35L43 48L55 56L46 80L50 82C80 62 86 46 82 34C77 20 59 20 50 35Z',RD,NO)+l('M50 35L43 48L55 56L46 72',W,4),
    golias: p('M54 88V34C54 20 82 20 82 34V88Z',PD)+c(61,40,4,G,NO)+c(74,40,4,G,NO)+l('M62 54H74',O,5)+p('M16 88V68C16 58 38 58 38 68V88Z',V)+c(23,72,2.5,O,NO)+c(31,72,2.5,O,NO)+p('M27 18L42 36H33V52H21V36H12Z',G),
    bau: p('M14 46C14 24 24 18 34 18H66C76 18 86 24 86 46Z',BR)+r(14,46,72,38,BRD,4)+r(24,19,9,65,G,1)+r(67,19,9,65,G,1)+r(14,42,72,8,GD,1)+r(41,38,18,22,G)+c(50,47,4,O,NO)+r(48,48,4,8,O,1,NO),
    cartas: card('rotate(-20 50 90)',R)+card('rotate(20 50 90)',B)+card('translate(0 -2)',G),
    treinador: r(26,46,48,9,S2)+r(16,28,14,45,BD,4)+r(70,28,14,45,BD,4)+r(7,37,10,27,B,3)+r(83,37,10,27,B,3)+star(50,24,13,G),
    elite: p('M50 8L82 30V46L50 24L18 46V30Z',G)+p('M50 34L82 56V72L50 50L18 72V56Z',OR)+p('M50 60L76 78V92L50 74L24 92V78Z',R),
    elementos: [OR,V,B,'#8fe9ff',G,BR].map((f,i)=>{const a=i*Math.PI/3-Math.PI/2;return c((50+27*Math.cos(a)).toFixed(1),(50+27*Math.sin(a)).toFixed(1),13,f)}).join('')+star(50,50,14,W),
    ovo: p('M50 10C70 10 80 42 80 60A30 30 0 0 1 20 60C20 42 30 10 50 10Z',W)+c(38,42,7,V,NO)+c(62,56,8,V,NO)+c(42,72,6,V,NO)+l('M22 50L34 58L43 48L54 60L64 44L78 52',O,4),
    cuidado: heart('#ff8aa5')+`<g transform="rotate(-35 50 50)">${r(24,40,52,20,W,9)}${r(41,40,18,20,WD,1,NO)}${c(33,50,2.4,O,NO)}${c(67,50,2.4,O,NO)}${c(46,46,1.9,O,NO)}${c(54,46,1.9,O,NO)}${c(46,54,1.9,O,NO)}${c(54,54,1.9,O,NO)}</g>`,
    torcida: p('M22 58L30 86H42L36 58Z',GD)+p('M14 40H34L70 18V80L34 60H14Z',G)+p('M34 40L70 18V80L34 60Z',OR,NO)+r(68,14,9,70,W)+l('M85 32L93 26M86 49H96M85 66L93 72',W,5),
    dupla: flame(-6,16,.72)+flame(34,16,.72)+l('M36 24L50 12L64 24',G,6),
    popular: person(24,42,.9,B)+person(76,42,.9,P)+person(50,44,1.15,G),
    duelo: sword('rotate(-42 50 52)')+sword('rotate(42 50 52)'),
    vitrine: r(12,18,76,64,GD,4)+r(20,26,60,48,'#8fd8ff',2)+p('M20 74L40 46L54 62L64 50L80 70V74Z',VD)+c(66,38,7,'#ffe27a',NO),
    missao: r(20,14,60,72,W,5)+r(36,8,28,14,GD,4)+l('M30 38L36 44L45 32M30 62L36 68L45 56',VD,6)+l('M54 38H70M54 62H70',WD,6)};
  // Forma da moldura por grupo e metal por nível.
  const SHAPE = {foco: 'M60 4L110 18V62C110 90 88 108 60 117C32 108 10 90 10 62V18Z', aventura: 'M60 3L111 31V89L60 117L9 89V31Z', monstros: 'M60 3A57 57 0 1 1 59.9 3Z', amigos: 'M37 5H83L115 37V83L83 115H37L5 83V37Z'};
  const METAL = { bronze: ['#f0b27a', '#a55a28'], prata: ['#f4f8fc', '#8b9cb1'], ouro: ['#ffe58a', '#c98512'], trancada: ['#5b7596', '#2f4865'] };
  let count = 0;
  function svg(id, badge, tier) {
    const metal = !tier ? 'trancada' : badge.levels.length === 1 ? 'ouro' : ['bronze', 'prata', 'ouro'][tier - 1];
    const key = `badge${count++}`;
    const [light, dark] = METAL[metal];
    const shape = SHAPE[badge.group];
    const foco = badge.group === 'foco';
    return `<svg class="badge-art" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><linearGradient id="${key}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient><linearGradient id="${key}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tier ? '#1f6bb5' : '#1d3a5c'}"/><stop offset="1" stop-color="${tier ? '#0a2f5c' : '#12294a'}"/></linearGradient></defs><path d="${shape}" fill="url(#${key})" stroke="${O}" stroke-width="3" stroke-linejoin="round"/><g transform="translate(60 60) scale(.84) translate(-60 -60)"><path d="${shape}" fill="url(#${key}b)" stroke="${O}" stroke-width="2.5" stroke-linejoin="round"/></g><g transform="translate(${foco ? 22 : 20} ${foco ? 17 : 20}) scale(${foco ? .76 : .8})" stroke="${O}" stroke-width="3.5" stroke-linejoin="round" ${tier ? '' : 'opacity=".3" style="filter:grayscale(1)"'}>${ICON[id]}</g></svg>`;
  }
  return { svg };
})();
