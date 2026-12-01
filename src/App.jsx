import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import ToastProvider from "./components/ToastProvider";
import Login from "./pages/Login";
import PrivateRoute from "./components/PrivateRoute";
import FilaDia from "./pages/FilaDia";
import Avisos from "./pages/Avisos";
import Estoque from "./pages/Estoque";
import Chat from "./pages/Chat";
import Layout from "./components/Layout";
import { ChatProvider } from "./contexts/ChatContext";
import Documentos from "./pages/Documentos";
import Pagina from "./components/Pagina";
import Pacientes from "./pages/Pacientes";
import FilaEspera from "./pages/FilaEspera";
import Configuracoes from "./pages/Configuracoes";
import Dashboard from "./pages/Dashboard";
import Landing from "./pages/Landing/Landing";

function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          {/* Primeira tela do site: apresentação. Quem já está logado é enviado ao sistema pela própria Landing. */}
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />

          {/* A tela semanal foi substituída pela Fila do dia */}
          <Route path="/agendamentos" element={<Navigate to="/fila-dia" replace />} />

          <Route element={<PrivateRoute />}>
            {/* O ChatProvider fica acima do Layout: a conexão em tempo real e o selo do menu valem para todas as telas */}
            <Route
              element={
                <ChatProvider>
                  <Layout />
                </ChatProvider>
              }
            >
              <Route path="/fila-dia" element={<FilaDia />} />
              <Route path="/fila-de-espera" element={<FilaEspera />} />
              <Route path="/pacientes" element={<Pacientes />} />
              <Route path="/estoque" element={<Estoque />} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/avisos" element={<Avisos />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/documentos" element={<Documentos />} />
              <Route path="/configuracoes" element={<Configuracoes />} />
            </Route>
          </Route>

          {/* Endereço que não existe: volta para a apresentação */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;