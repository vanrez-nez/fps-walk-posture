import './style.css';
import { Game } from './game';

const app = document.querySelector<HTMLDivElement>('#app');

if (!app) {
  throw new Error('Missing #app element');
}

new Game(app);

