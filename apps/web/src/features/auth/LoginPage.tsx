import { LoginForm } from "@epi/login";
import { useAuthStore } from "../../store/auth.store";
import Logo from "../../assets/logo.svg";
import LogoText from "../../assets/logo-text.svg";
import mexicoOne from "../../assets/header-icon-mexico.svg";
import mexicoTwo from "../../assets/satisfactory-icon-mexico.svg";
import belizeOne from "../../assets/header-icon-belice.svg";
import belizeTwo from "../../assets/satisfactory-icon-belice.svg";
import costaRicaOne from "../../assets/header-icon-cr.svg";
import costaRicaTwo from "../../assets/satisfactory-icon-cr.svg";
import galapagosOne from "../../assets/header-icon-galapagos.svg";
import galapagosTwo from "../../assets/satisfactory-icon-galapagos.svg";
import yellowstoneOne from "../../assets/header-icon-yell.svg";
import yellowstoneTwo from "../../assets/satisfactory-icon-yell.svg";
import { useI18n } from "../../lib/i18n";
import "./login.css";

const sites = [
  { name: "México", nameEn: "Mexico", animals: [mexicoOne, mexicoTwo] },
  { name: "Belice", nameEn: "Belize", animals: [belizeOne, belizeTwo] },
  {
    name: "Costa Rica",
    nameEn: "Costa Rica",
    animals: [costaRicaOne, costaRicaTwo],
  },
  {
    name: "Galápagos",
    nameEn: "Galápagos",
    animals: [galapagosOne, galapagosTwo],
  },
  {
    name: "Yellowstone",
    nameEn: "Yellowstone",
    animals: [yellowstoneOne, yellowstoneTwo],
  },
] as const;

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
        <p className="login-story__tagline">
          Conservation
          <br />
          for the next
          <br />
          generation
        </p>
        <div className="login-wildlife" aria-hidden="true">
          <div className="login-wildlife__ring login-wildlife__ring--one" />
          <div className="login-wildlife__ring login-wildlife__ring--two" />
          {sites.map((site, index) => (
            <div
              key={site.name}
              className={`login-wildlife__scene login-wildlife__scene--${index}`}
            >
              <img
                className="login-wildlife__animal login-wildlife__animal--one"
                src={site.animals[0]}
                alt=""
              />
              <img
                className="login-wildlife__animal login-wildlife__animal--two"
                src={site.animals[1]}
                alt=""
              />
              <span className="login-wildlife__site">
                {lang === "en" ? site.nameEn : site.name}
              </span>
            </div>
          ))}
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
