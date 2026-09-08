const { getRequestConfig } = require("next-intl/server");
const { hasLocale } = require("next-intl");

const locales = ["th", "en"];
const defaultLocale = "th";

module.exports = getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(locales, requested) ? requested : defaultLocale;
  return {
    locale,
    messages: require(`../messages/${locale}.json`),
  };
});

module.exports.locales = locales;
module.exports.defaultLocale = defaultLocale;
