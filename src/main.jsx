import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/anek-latin';
import '@fontsource-variable/anek-tamil';
import './styles.css';
import Tests from './admin/Tests';
import TestPage from './admin/TestPage';
import Exam from './exam/Exam';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/admin" element={<Tests />} />
      <Route path="/admin/tests/:id" element={<TestPage />} />
      <Route path="/exam/:code" element={<Exam />} />
      <Route path="*" element={<Navigate to="/admin" />} />
    </Routes>
  </BrowserRouter>,
);
