// Start of the candidate page. It has its own file, so phones do not download the admin pages.
import { createRoot } from 'react-dom/client';
import '../styles.css';
import Exam from './Exam';

createRoot(document.getElementById('root')).render(<Exam />);
