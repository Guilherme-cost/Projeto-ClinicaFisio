import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function PrivateRoute() {
  const { estaAutenticado } = useAuth();
  const local = useLocation();

  if (!estaAutenticado) {
    const de = local.pathname + local.search + local.hash;
    // Sem sessão (saiu, a sessão expirou ou abriu um endereço protegido): vai sempre ao login,
    // guardando a página pedida para voltar a ela depois. A apresentação só aparece na URL raiz.
    return <Navigate to="/login" replace state={{ de }} />;
  }
  return <Outlet />;
}