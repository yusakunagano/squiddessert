// 選手IDで試合設定と見た目を結び付ける。能力値は game/settings.js で管理。
const playerAppearance = {
  mederer: { face: [0.5, 0.39, 0.27], photo: 'img/mederer.jpg', hair: 'short', hairC: '#5a3a22', band: '#ffffff', skin: '#f0c8a6', shirt: '#d93b3b' },
  cinnamon: { face: [0.5, 0.32, 0.24], photo: 'img/cinnamon.jpg', hair: 'curly', hairC: '#c0582b', skin: '#f3cfb3', shirt: '#2fbf71' },
  nadare: { face: [0.51, 0.31, 0.24], photo: 'img/nadare.jpg', hair: 'long', hairC: '#2a1a10', band: '#d23a2a', skin: '#d9a982', shirt: '#ff8a1f' },
  alcaros: { face: [0.49, 0.39, 0.25], photo: 'img/alcaros.jpg', hair: 'short', hairC: '#2b1d14', skin: '#d6a37c', shirt: '#3a7bd5' },
  shakovic: { face: [0.5, 0.32, 0.25], photo: 'img/shakovic.jpg', hair: 'crop', hairC: '#3a2a20', skin: '#ecc4a2', shirt: '#1f2a44' },
  nishikigoi: { face: [0.49, 0.36, 0.27], photo: 'img/nishikigoi.jpg', hair: 'short', hairC: '#111111', skin: '#e6b98f', shirt: '#f0f0f0' },
  naoko: { face: [0.51, 0.32, 0.23], photo: 'img/naoko.jpg', hair: 'bun', hairC: '#2a1a12', band: '#ff4fa3', skin: '#8d5a3b', shirt: '#ff4fa3' },
  kimiko: { face: [0.5, 0.33, 0.25], photo: 'img/kimiko.jpg', hair: 'bob', hairC: '#111111', skin: '#efc9a4', shirt: '#ffd23f' },
  univ: { face: [0.5, 0.31, 0.24], photo: 'img/univ.jpg', hair: 'crop', hairC: '#1c140e', band: '#2f7cf6', skin: '#e9c09a', shirt: '#1f6feb' },
  hs: { face: [0.49, 0.36, 0.25], photo: 'img/hs.jpg', hair: 'bun', hairC: '#2a1a12', skin: '#f0c9a6', shirt: '#13a39a' },
  kids: { face: [0.49, 0.4, 0.27], photo: 'img/kids.jpg', hair: 'short', hairC: '#3a2414', band: '#ffb000', skin: '#f3cfae', shirt: '#ff7a1a' },
};
for (const player of CHARS) {
  Object.assign(player, playerAppearance[player.id] || {
    hair: 'short', hairC: '#35241c', skin: '#e2b48c', shirt: '#2f7cf6'
  });
}
