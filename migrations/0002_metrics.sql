CREATE TABLE daily_metrics (
  day TEXT NOT NULL CHECK (date(day, '+0 days') IS NOT NULL AND day = date(day, '+0 days')),
  name TEXT NOT NULL,
  locale TEXT NOT NULL,
  dimension TEXT NOT NULL,
  total INTEGER NOT NULL CHECK (typeof(total) = 'integer' AND total >= 0),
  PRIMARY KEY (day, name, locale, dimension),
  CHECK (
    (name IN ('batches','actions') AND locale = '' AND dimension = '') OR
    (locale IN ('uk','en') AND (
      (name IN ('cta_click','cv_download_click','locale_change','contact_sent') AND dimension = '') OR
      (name = 'contact_click' AND dimension IN ('Email','LinkedIn','GitHub','Telegram','Instagram','DOU','Djinni')) OR
      (name = 'case_open' AND dimension IN (
        'alpaca-expo/gallery','bokko/gallery','bokko/approach',
        'casa-natura/gallery','caviar-berry/gallery','caviar-berry/approach',
        'echocode/gallery','echocode/approach','showroomer/gallery'
      ))
    ))
  )
) WITHOUT ROWID;
