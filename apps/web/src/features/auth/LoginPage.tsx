import { useEffect, useState } from "react";
import { LoginForm } from "@epi/login";
import { useAuthStore } from "../../store/auth.store";
import Logo from "../../assets/logo.svg";
import LogoText from "../../assets/logo-text.svg";
import photo1 from "../../assets/login/field-forest.jpg";
import photo2 from "../../assets/login/field-snow-group.jpg";
import photo3 from "../../assets/login/field-ocean.jpg";
import photo4 from "../../assets/login/field-wildlife.jpg";
import photo5 from "../../assets/login/field-snow-break.jpg";
import photo6 from "../../assets/login/field-beach.jpg";
import { useI18n } from "../../lib/i18n";
import "./login.css";

const photos = [photo1, photo2, photo3, photo4, photo5, photo6];

export function LoginPage() {
  const { login, isLoading, error, errorCode, clearError } = useAuthStore();
  const { t, lang, setLang, errorMessage } = useI18n();
  const [photo, setPhoto] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const update = () => setReducedMotion(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (paused || reducedMotion) return;
    const timer = window.setInterval(() => setPhoto(current => (current + 1) % photos.length), 7000);
    return () => window.clearInterval(timer);
  }, [paused, reducedMotion]);

  return (
    <main className="login-shell">
      <section className="login-story" aria-label={t("login.natureLabel")}>
        <div className="login-carousel" aria-hidden="true">
          {photos.map((src, index) => <img key={src} src={src} alt="" className={`login-carousel__image${index === photo ? " is-visible" : ""}`} />)}
        </div>
        <div className="login-story__brand">
          <img src={Logo} alt="" />
          <img src={LogoText} alt={t("app.name")} />
        </div>
        <p className="login-story__tagline">
          Conservation<br />for the next<br />generation
        </p>
        <div className="login-carousel__controls" role="group" aria-label={lang === "en" ? "Photo carousel" : "Carrusel de fotos"}>
          {photos.map((src, index) => <button key={src} type="button" className={`login-carousel__dot${index === photo ? " is-active" : ""}`} aria-label={`${lang === "en" ? "Show photo" : "Mostrar foto"} ${index + 1}`} aria-pressed={index === photo} onClick={() => { setPhoto(index); setPaused(true); }} />)}
          {!reducedMotion && <button type="button" className="login-carousel__pause" onClick={() => setPaused(value => !value)} aria-label={paused ? (lang === "en" ? "Play slideshow" : "Reanudar carrusel") : (lang === "en" ? "Pause slideshow" : "Pausar carrusel")}>{paused ? "▶" : "Ⅱ"}</button>}
        </div>
      </section>

      <section className="login-access" aria-label={t("login.signIn")}>
        <div className="login-access__top">
          <label htmlFor="login-language">{t("login.language")}</label>
          <select
            id="login-language"
            value={lang}
            onChange={(event) =>
              setLang(event.target.value === "en" ? "en" : "es")
            }
          >
            <option value="es">Español</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="login-access__content">
          <div className="login-access__mobile-brand">
            <img src={Logo} alt="" />
            <img src={LogoText} alt={t("app.name")} />
          </div>
          <div className="login-form-shell">
            <LoginForm
              locale={lang}
              loading={isLoading}
              error={errorCode ? errorMessage(errorCode) : error}
              brand={
                <div className="login-form-heading">
                  <span>{t("login.formEyebrow")}</span>
                  <h1>{t("login.welcome")}</h1>
                  <p>{t("login.formDescription")}</p>
                </div>
              }
              onSubmit={async (credentials) => {
                clearError();
                try {
                  await login(credentials);
                } catch {
                  /* El store expone el error traducible. */
                }
              }}
            />
          </div>
          <p className="login-access__footer">
            {t("app.name")} <span aria-hidden="true">·</span>{" "}
            {t("login.footer")}
          </p>
        </div>
      </section>
    </main>
  );
}
