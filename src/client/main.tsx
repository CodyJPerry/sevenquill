import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/grenze-gotisch/600.css';
import '@fontsource/grenze/600.css';
import '@fontsource/young-serif/400.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor } from './editor';
import { StartPage } from './start-page';
import './style.css';

const pageId = /^\/p\/([A-Za-z0-9_-]+)\/?$/.exec(location.pathname)?.[1];

createRoot(document.getElementById('root')!).render(<StrictMode>{pageId ? <Editor pageId={pageId} /> : <StartPage />}</StrictMode>);
