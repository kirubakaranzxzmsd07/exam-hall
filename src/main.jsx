// start of the admin pages, the candidate page starts in exam/main.jsx
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './styles.css';
import Tests from './admin/Tests';
import TestPage from './admin/TestPage';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/admin" element={<Tests />} />
      <Route path="/admin/tests/:id" element={<TestPage />} />
      <Route path="*" element={<Navigate to="/admin" />} />
    </Routes>
  </BrowserRouter>,
);
