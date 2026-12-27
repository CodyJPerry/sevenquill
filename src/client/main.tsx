import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor } from './editor';
import { StartPage } from './start-page';
import './style.css';

const pageId = /^\/p\/([A-Za-z0-9_-]+)\/?$/.exec(location.pathname)?.[1];

createRoot(document.getElementById('root')!).render(<StrictMode>{pageId ? <Editor pageId={pageId} /> : <StartPage />}</StrictMode>);
