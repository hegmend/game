# Нічний рейс · Сіра зона

3D-гра на [three.js](https://threejs.org/) (графіка) і [cannon-es](https://github.com/pmndrs/cannon-es) (фізика), зібрана через [Vite](https://vite.dev/).

## Запуск

Потрібен Node.js 20+.

```sh
npm install      # один раз: встановити three, cannon-es, vite
npm run dev      # режим розробки: http://localhost:5173, перезавантажується при змінах
npm run build    # зібрати готову гру в dist/
npm run preview  # перевірити зібрану версію локально
```

Подвійним кліком `index.html` гра не запуститься: браузер не завантажує ES-модулі з `file://`. Відкривай її через `npm run dev` або виклади вміст `dist/` на будь-який хостинг.

Можна й через VS Code Live Server (чи інший статичний сервер), але лише після `npm install`: `index.html` має import map, який вказує браузеру, що `three` і `cannon-es` лежать у `node_modules/`.

## Структура

```
index.html            розмітка + підключення css/style.css і js/main.js
css/style.css         стилі
js/main.js            точка входу: ініціалізація й головний цикл
js/game/              логіка без графіки
  utils.js            clamp, smoothstep, seededRandom
  map.js              бази, дороги, КПП, типи покриття
  terrain.js          рельєф, дерева, будівлі, фізичний світ
  walk.js             режим «пішки»
  cargo.js            вантаж, маса, центр мас
  van.js              фізика фургона (RaycastVehicle)
  patrol.js           патруль і охорона КПП
  trip.js             рейс: стан гри, КПП, штрафи, фініш
js/render/            3D-графіка (three.js)
  meshes.js           примітиви, матеріали, текстури, світло
  characters.js       персонажі й камера пішого режиму
  scene.js            небо, рельєф, дерева, будівлі, дороги
  vehicles.js         фургон, поліцейська машина, бризки
  renderer.js         WebGLRenderer, камери, кадр
js/ui/                інтерфейс
  minimap.js          мінікарта й велика карта
  input.js            клавіші керування
  ui.js               меню, HUD, екрани
```
