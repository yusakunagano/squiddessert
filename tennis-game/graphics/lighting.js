const M = (color, opt = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, opt));

// ライト
scene.add(new THREE.HemisphereLight('#e3efff','#c79879',.76));
const rimLight=new THREE.DirectionalLight('#c0dbff',.32);
rimLight.position.set(6,4,-9);
scene.add(rimLight);
const sun = new THREE.DirectionalLight('#fff0d8', 1.07);
sun.position.set(-15, 23, 9); sun.castShadow = true;
const shadowSize=Math.min(renderer.capabilities.maxTextureSize,innerWidth<700?2048:3072);
sun.shadow.mapSize.set(shadowSize,shadowSize);
Object.assign(sun.shadow.camera, { left:-19,right:19,top:19,bottom:-19, near: 1, far: 110 }); // 屋根の影まで入る広さ
sun.shadow.bias=-.00012;
sun.shadow.normalBias=.012;
scene.add(sun);
