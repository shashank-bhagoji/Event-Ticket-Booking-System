import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Ticket } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { errorMessage } from "../services/api";

export default function AuthPage() {
    const [registering, setRegistering] = useState(false);
    const [form, setForm] = useState({
        name: "", email: "", password: ""
    });
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const { login } = useAuth();
    const navigate = useNavigate();

    async function submit(event) {
        event.preventDefault();
        setError("");
        setLoading(true);

        try {
            if (registering) {
                await api.post("/auth/register", form);
            }

            await login({
                email: form.email,
                password: form.password,
            });

            navigate("/");
        } catch (error) {
            setError(errorMessage(error));
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="min-h-screen grid place-items-center p-6">
            <form onSubmit={submit}
                className="bg-white shadow-xl rounded-2xl p-8 w-full max-w-md space-y-5">

                <Ticket size={38} className="text-indigo-600" />

                <h1 className="text-3xl font-bold">
                    {registering ? "Create account" : "Welcome back"}
                </h1>

                <p className="text-slate-500">
                    Discover events. Book your next experience.
                </p>

                {registering && (
                    <label className="block">
                        Full name
                        <input required minLength={2} maxLength={100}
                            value={form.name}
                            onChange={e => setForm({
                                ...form, name: e.target.value
                            })} />
                    </label>
                )}

                <label className="block">
                    Email
                    <input required type="email" maxLength={255}
                        value={form.email}
                        onChange={e => setForm({
                            ...form, email: e.target.value
                        })} />
                </label>

                <label className="block">
                    Password
                    <input required type="password" minLength={registering ? 8 : 1} maxLength={72}
                        value={form.password}
                        onChange={e => setForm({
                            ...form, password: e.target.value
                        })} />
                </label>

                {error && <p role="alert" className="text-red-600">{error}</p>}

                <button disabled={loading}
                    className="bg-indigo-600 text-white rounded-lg p-3 w-full">
                    {loading ? "Please wait..." :
                        registering ? "Register" : "Sign in"}
                </button>

                <button type="button"
                    className="text-indigo-600 w-full"
                    onClick={() => {
                        setRegistering(!registering);
                        setError("");
                    }}>
                    {registering ? "Already registered? Sign in" :
                        "New here? Create an account"}
                </button>
            </form>
        </main>
    );
}