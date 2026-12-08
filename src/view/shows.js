// 电视短片：全部为原创程序动画。要替换成自己的视频，把对应条目改成
// { title: '名称', video: 'media/your.mp4' } 并把文件放进 public/media/。
const bg = (x, a, b) => {
  const g = x.createLinearGradient(0, 0, 0, 144);
  g.addColorStop(0, a); g.addColorStop(1, b);
  x.fillStyle = g; x.fillRect(0, 0, 256, 144);
};
const dot = (x, px, py, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); };
const tri = (x, a, b, c, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.lineTo(...c); x.fill(); };

export const SHOWS = {
  cabin: [
    { title: '小狐狸看极光', draw(x, t) {
      bg(x, '#081030', '#24406a');
      for (let i = 0; i < 3; i++) { x.strokeStyle = `rgba(80,255,170,${0.35 - i * 0.08})`; x.lineWidth = 10; x.beginPath(); for (let p = 0; p <= 256; p += 8) x.lineTo(p, 30 + i * 14 + Math.sin(p / 28 + t + i) * 10); x.stroke(); }
      x.fillStyle = '#e8f0fb'; x.fillRect(0, 112, 256, 32);
      const fx = ((t * 28) % 300) - 20, hop = Math.abs(Math.sin(t * 5)) * 6;
      dot(x, fx, 106 - hop, 11, '#f07a2c'); dot(x, fx + 11, 98 - hop, 8, '#f07a2c');
      tri(x, [fx + 6, 93 - hop], [fx + 8, 83 - hop], [fx + 13, 91 - hop], '#f07a2c');
      tri(x, [fx - 8, 106 - hop], [fx - 28, 96 - hop], [fx - 10, 112 - hop], '#fff2e0');
      dot(x, fx + 13, 97 - hop, 1.5, '#111');
    } },
    { title: '雪人的一天', draw(x, t) {
      const day = (Math.sin(t * 0.3) + 1) / 2;
      bg(x, day > 0.5 ? '#7db8ee' : '#1b2450', '#cfe3f8');
      dot(x, 30 + ((t * 8) % 196), 34, 13, day > 0.5 ? '#ffd860' : '#f4f4ff');
      x.fillStyle = '#fff'; x.fillRect(0, 110, 256, 34);
      const sway = Math.sin(t * 2) * 5;
      dot(x, 128, 98, 24, '#f8fbff'); dot(x, 128 + sway * 0.5, 66, 17, '#f8fbff'); dot(x, 128 + sway, 42, 12, '#f8fbff');
      dot(x, 124 + sway, 40, 2, '#222'); dot(x, 133 + sway, 40, 2, '#222');
      tri(x, [128 + sway, 44], [146 + sway, 47], [128 + sway, 48], '#f08030');
      x.fillStyle = '#c0304a'; x.fillRect(114 + sway * 0.7, 52, 30, 6);
      for (let i = 0; i < 40; i++) dot(x, (i * 47 + t * 10) % 256, (i * 31 + t * 22) % 144, 1.4, '#fff');
    } },
    { title: '纸船远航', draw(x, t) {
      bg(x, '#f6a96c', '#7b4a86');
      dot(x, 190, 60, 22, '#ffe2a0');
      for (let row = 0; row < 4; row++) { x.fillStyle = ['#315c8a', '#27507c', '#1f436c', '#18365a'][row]; x.beginPath(); x.moveTo(0, 144); for (let p = 0; p <= 256; p += 8) x.lineTo(p, 84 + row * 15 + Math.sin(p / 20 + t * (1 + row * 0.3)) * 5); x.lineTo(256, 144); x.fill(); }
      const bx = 60 + Math.sin(t * 0.25) * 60 + 40, by = 84 + Math.sin(t * 1.6) * 5;
      tri(x, [bx - 28, by], [bx + 28, by], [bx, by + 16], '#fdfaf0');
      tri(x, [bx, by - 30], [bx - 14, by - 2], [bx + 14, by - 2], '#fff');
    } },
  ],
  glass: [
    { title: '珊瑚舞会', draw(x, t) {
      bg(x, '#0a5a72', '#062434');
      for (let i = 0; i < 9; i++) { x.strokeStyle = ['#ff6f7d', '#ffb347', '#c77dff'][i % 3]; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(14 + i * 29, 144); x.quadraticCurveTo(14 + i * 29 + Math.sin(t * 2 + i) * 18, 115, 14 + i * 29 + Math.sin(t * 2 + i + 1) * 12, 88 + (i % 3) * 8); x.stroke(); }
      for (let i = 0; i < 6; i++) { const fx = (i * 53 + t * (20 + i * 4)) % 290 - 16, fy = 30 + i * 11 + Math.sin(t * 3 + i) * 6; dot(x, fx, fy, 6, '#ff8a2a'); tri(x, [fx - 4, fy], [fx - 13, fy - 6], [fx - 13, fy + 6], '#ff8a2a'); x.fillStyle = '#fff'; x.fillRect(fx - 1, fy - 5, 2.5, 10); }
    } },
    { title: '鲸鱼与月亮', draw(x, t) {
      bg(x, '#0b1034', '#1d4a72');
      dot(x, 200, 34, 20, '#f6f2d8'); dot(x, 192, 30, 18, '#0f173f');
      const wx = 120 + Math.sin(t * 0.4) * 50, wy = 90 + Math.sin(t * 0.9) * 14;
      x.fillStyle = '#6f9ed8'; x.beginPath(); x.ellipse(wx, wy, 46, 20, Math.sin(t * 0.9) * 0.1, 0, 7); x.fill();
      tri(x, [wx - 40, wy], [wx - 72, wy - 20 + Math.sin(t * 3) * 6], [wx - 66, wy + 8], '#6f9ed8');
      dot(x, wx + 28, wy - 4, 3, '#0b1034');
      for (let i = 0; i < 12; i++) dot(x, wx + 20 + Math.sin(i * 3 + t) * 9, wy - 24 - ((t * 20 + i * 7) % 46), 2, '#bfe6ff');
    } },
    { title: '发光水母', draw(x, t) {
      bg(x, '#12062e', '#04101c');
      for (let i = 0; i < 5; i++) {
        const jx = 30 + i * 50 + Math.sin(t + i) * 10, jy = 160 - ((t * (10 + i * 3) + i * 50) % 190);
        const col = ['#ff8fe0', '#8fe8ff', '#b59bff'][i % 3], p = 1 + Math.sin(t * 3 + i) * 0.15;
        x.fillStyle = col; x.beginPath(); x.ellipse(jx, jy, 16 * p, 11 / p, 0, Math.PI, 0); x.fill();
        x.strokeStyle = col; x.lineWidth = 1.5; for (let k = -2; k <= 2; k++) { x.beginPath(); x.moveTo(jx + k * 6, jy); x.quadraticCurveTo(jx + k * 6 + Math.sin(t * 4 + k) * 7, jy + 14, jx + k * 5, jy + 28); x.stroke(); }
      }
    } },
  ],
};
