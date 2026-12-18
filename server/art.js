const shapes = {
  jacket: '<path d="M111 55 76 70 45 157 71 170 92 116 91 209 169 209 168 116 189 170 215 157 184 70 149 55 130 70Z"/><path class="detail" d="M111 55 130 83 149 55 M130 83V209 M98 118h25v25H98z M137 118h25v25h-25z"/>',
  shirt: '<path d="M107 58 72 72 47 122 75 138 91 109 91 208 169 208 169 109 185 138 213 122 188 72 153 58 130 70Z"/><path class="detail" d="M107 58 116 86 130 72 144 86 153 58 M130 72V208 M142 112h19v20h-19z"/>',
  tee: '<path d="M108 57 75 68 48 116 79 133 92 111 92 205 168 205 168 111 181 133 212 116 185 68 152 57 Q130 85 108 57Z"/><path class="detail" d="M108 57 Q130 98 152 57 M92 197H168"/>',
  trousers: '<path d="M94 50H166L174 108 164 218H135L130 126 123 218H94L86 108Z"/><path class="detail" d="M94 64H166 M130 64V115 M103 70l-8 35 M157 70l9 35 M106 120l-3 89 M154 120l-4 89"/>',
  tote: '<path d="M79 103H181L174 207H86Z"/><path class="detail" d="M100 106V79Q100 48 130 48T160 79V106 M86 113H174 M96 197H164"/>',
};
export function productArt(shape, color) {
  const fill = /^#[0-9a-f]{6}$/i.test(color) ? color : '#526c73';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260" role="img" aria-label="Fashion illustration">
  <defs><linearGradient id="fabric" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${fill}"/><stop offset="1" stop-color="${fill}" stop-opacity=".73"/></linearGradient></defs>
  <style>.detail{fill:none;stroke:#302b27;stroke-width:1.5;stroke-opacity:.6;stroke-linecap:round;stroke-linejoin:round}</style>
  <ellipse cx="130" cy="229" rx="69" ry="7" fill="#38291e" opacity=".09"/>
  <g fill="url(#fabric)" stroke="#302b27" stroke-opacity=".4" stroke-width="1.5" stroke-linejoin="round">${shapes[shape] || shapes.tee}</g></svg>`;
}
