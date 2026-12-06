import { getWhatsAppUrl, siteConfig } from "./config.js";
import { initConfigurator } from "./cad-configurator/configuratorUI.js";

function applyContactLinks() {
  const defaultMessage = "Olá! Quero conversar sobre um organizador feito sob medida.";
  const whatsappUrl = getWhatsAppUrl(defaultMessage);
  document.querySelectorAll(".js-whatsapp-link").forEach((link) => {
    if (whatsappUrl) {
      link.href = whatsappUrl;
      link.hidden = false;
    } else {
      link.removeAttribute("href");
      link.hidden = true;
    }
  });

  const socialSelectors = {
    instagram: ".js-instagram-link",
    tiktok: ".js-tiktok-link",
    pinterest: ".js-pinterest-link",
  };

  for (const [name, selector] of Object.entries(socialSelectors)) {
    const url = siteConfig.socials[name];
    document.querySelectorAll(selector).forEach((link) => {
      if (url) {
        link.href = url;
        link.hidden = false;
      } else {
        link.hidden = true;
      }
    });
  }

  document.querySelectorAll(".js-email-link").forEach((link) => {
    if (siteConfig.email) {
      link.href = `mailto:${siteConfig.email}`;
      link.hidden = false;
    } else {
      link.hidden = true;
    }
  });
}

function initMobileMenu() {
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector("#primary-nav");
  if (!(toggle instanceof HTMLButtonElement) || !(nav instanceof HTMLElement)) return;

  const setOpen = (open) => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    nav.classList.toggle("is-open", open);
  };

  toggle.addEventListener("click", () => {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });
  nav.addEventListener("click", (event) => {
    if (event.target instanceof HTMLAnchorElement) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
  window.matchMedia("(min-width: 761px)").addEventListener("change", () => setOpen(false));
}

const year = document.querySelector("#current-year");
if (year) year.textContent = String(new Date().getFullYear());

applyContactLinks();
initMobileMenu();
initConfigurator();
