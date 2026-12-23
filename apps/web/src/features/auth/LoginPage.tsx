import { LoginForm } from "@epi/login";
import { useAuthStore } from "../../store/auth.store";
import Logo from "../../assets/logo.svg";
import LogoText from "../../assets/logo-text.svg";
import conservationArtwork from "../../assets/conservation-next-generation.png";
import { useI18n } from "../../lib/i18n";
import "./login.css";

export function LoginPage() {
  const { login, isLoading, error, errorCode, clearError } = useAuthStore();
  const { t, lang, setLang, errorMessage } = useI18n();

  return (
    <main className="login-shell">
      <section className="login-story" aria-label={t("login.natureLabel")}>
        <div className="login-story__brand">
          <img src={Logo} alt="" />
          <img src={LogoText} alt={t("app.name")} />
        </div>
        <div className="login-story__artwork">
          <img src={conservationArtwork} alt="Conservation for the next generation" />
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
