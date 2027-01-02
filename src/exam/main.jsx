// Start of the candidate page. It has its own file, so phones do not download the admin pages.
import { createRoot } from 'react-dom/client';
import '../styles.css';
import Exam from './Exam';
import FindTest from './FindTest';

const code = window.location.pathname.split('/')[2]; // /exam/a1b2c3d4e5
if (code && window.ExamApp) localStorage.exam = code; // the app shows it next time

createRoot(document.getElementById('root')).render(code ? <Exam code={code} /> : <FindTest />);
