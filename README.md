<div align="center">
  <img src="assets/icon.png" alt="NovaTube" width="96" height="96" />
  <h1>NovaTube</h1>
  <p><b>Стильный десктопный клиент для YouTube на базе Electron в тёмно-рубиновом стеклянном дизайне</b></p>
  <p>
    <a href="https://github.com/romchik1232/NovaTube/releases/latest">
      <img src="https://img.shields.io/badge/Скачать-Windows%20(.exe)-ff172e?style=for-the-badge&logo=windows&logoColor=white" alt="Скачать для Windows" />
    </a>
    <a href="https://github.com/romchik1232/NovaTube/releases/latest">
      <img src="https://img.shields.io/badge/Скачать-Linux%20(AppImage%20%2F%20.deb)-222226?style=for-the-badge&logo=linux&logoColor=white" alt="Скачать для Linux" />
    </a>
  </p>
</div>

---

## Демонстрация возможностей

<table>
  <tr>
    <td width="50%" align="center">
      <b>Стеклянный интерфейс и выезжающая шторка</b><br /><br />
      <img src="docs/demos/interface.gif" alt="Интерфейс и выезжающая шторка" width="100%" /><br />
      <sub>Анимированный фон, сближенная шторка поиска с плавным градиентом к краям и защита от боковой панели</sub>
    </td>
    <td width="50%" align="center">
      <b>Умный автоскип рекламы</b><br /><br />
      <img src="docs/demos/adskip.gif" alt="Автоскип рекламы" width="100%" /><br />
      <sub>Мгновенный мьют, перемотка 16x, нативный клик по Skip, автоскип в Shorts и сетка без дыр</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <b>Перевод, PiP и горячие клавиши</b><br /><br />
      <img src="docs/demos/tools.gif" alt="Перевод, PiP и горячие клавиши" width="100%" /><br />
      <sub>Встроенный перевод страницы, «Картинка в картинке», скорость (<code>[</code> <code>]</code> <code>\</code>) и усиление звука (<code>Alt+↑/↓</code>)</sub>
    </td>
    <td width="50%" align="center">
      <b>Зимний и новогодний вайб + салют 🎄</b><br /><br />
      <img src="docs/demos/newyear.gif" alt="Новогодний декор и салют" width="100%" /><br />
      <sub>Снежинки зимой, гирлянда с шариками и ёлочкой на Новый год, а по клику на 🎄 в шапке — салют</sub>
    </td>
  </tr>
</table>

## Все фичи

- **Тёмно-красный стеклянный дизайн:** анимированный фон с реакцией на звук видео, скруглённый плеер, обновлённый интерфейс страниц каналов (с локальной анимацией переключения вкладок) и синхронизированные переходы.
- **Чистый YouTube без рекламы и мусора:** автоскип видео-рекламы (включая финальную заставку `Skip >|` и зависшую вторую рекламу), автоскип рекламы в Shorts, скрытие баннеров и YouTube Playables с автоматической перестройкой сетки без пустых дыр.
- **Адаптивная производительность:** мониторинг загрузки CPU и сети — при высокой нагрузке эффекты или качество видео автоматически снижаются, а при свободной сети заранее подгружается лента и защищается буфер ролика.
- **Удобные инструменты:** Picture-in-Picture (`PiP`), встроенный перевод страницы (Google Translate), горячие клавиши скорости (`[`, `]`, `\`) и усиления громкости (`Alt + ↑/↓`).

## Запуск и сборка

```bash
npm install
npm start         # запуск в режиме разработки
npm run dist      # сборка установщика Windows (.exe)
npm run dist:linux # сборка для Linux (.AppImage и .deb)
```

### Установка на Linux

- **AppImage** (работает на любом дистрибутиве):
  ```bash
  chmod +x NovaTube-*.AppImage
  ./NovaTube-*.AppImage
  ```
- **Debian / Ubuntu / Mint (`.deb`):**
  ```bash
  sudo apt install ./novatube_*_amd64.deb
  ```
