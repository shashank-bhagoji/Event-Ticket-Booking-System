import {
    BrowserRouter, Routes, Route, Link, Navigate
} from "react-router-dom";

import { AuthProvider, useAuth } from "./context/AuthContext";
import AuthPage from "./pages/AuthPage";
import Dashboard from "./pages/Dashboard";
import MyBookings from "./pages/MyBookings";
import AdminDashboard from "./pages/AdminDashboard";

function Protected({ children, admin = false }) {
    const { user } = useAuth();

    if (!user) return <Navigate to="/login" replace />;

    if (admin && user.role !== "ADMIN")
        return <Navigate to="/" replace />;

    return children;
}

function Navigation() {
    const { user, logout } = useAuth();

    if (!user) return null;

    return (
        <nav className="bg-white border-b p-4 flex flex-wrap gap-5 items-center">
            <Link to="/" className="font-bold text-xl text-indigo-600">
                EventPass
            </Link>

            <Link to="/">Discover</Link>
            <Link to="/bookings">My Bookings</Link>

            {user.role === "ADMIN" &&
                <Link to="/admin">Admin Dashboard</Link>}

            <div className="ml-auto flex items-center gap-4">
                <span>{user.name}</span>
                <button onClick={logout}>Logout</button>
            </div>
        </nav>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <Navigation />

                <Routes>
                    <Route path="/login" element={<AuthPage />} />

                    <Route path="/" element={
                        <Protected><Dashboard /></Protected>
                    } />

                    <Route path="/bookings" element={
                        <Protected><MyBookings /></Protected>
                    } />

                    <Route path="/admin" element={
                        <Protected admin><AdminDashboard /></Protected>
                    } />

                    <Route path="*" element={<Navigate to="/" />} />
                </Routes>
            </AuthProvider>
        </BrowserRouter>
    );
}