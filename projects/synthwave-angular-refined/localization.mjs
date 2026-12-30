import assert from 'node:assert/strict';
import path from 'node:path';

const locales = {
  en: {
    name: 'Synthwave Angular Refined Custom',
    faceId: '261219146',
    months: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
    calorieUnit: 'kcal',
    stepsCaption: 'STEPS',
  },
  ru: {
    name: 'Synthwave Angular Refined (Русский)',
    faceId: '261219147',
    months: ['ЯНВ', 'ФЕВ', 'МАР', 'АПР', 'МАЯ', 'ИЮН', 'ИЮЛ', 'АВГ', 'СЕН', 'ОКТ', 'НОЯ', 'ДЕК'],
    weekdays: ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'],
    pulseUnit: 'УД/МИН',
    calorieUnit: 'ККАЛ',
    stepsCaption: 'ШАГИ',
    choices: {
      'Battery': 'Заряд',
      'Calories': 'Калории',
      'Heart rate': 'Пульс',
      'Steps': 'Шаги',
      'Battery · Solid': 'Заряд · сплошная',
      'Calories · Solid': 'Калории · сплошная',
      'Steps · Solid': 'Шаги · сплошная',
      'Stress': 'Стресс',
      'Cyan time': 'Бирюзовый',
      'Magenta time': 'Розовый',
      'Gradient time': 'Градиент',
      'DD.MM Weekday': 'ДД.ММ + день',
      'DD/MM Weekday': 'ДД/ММ + день',
      'MM/DD Weekday': 'ММ/ДД + день',
      'DD.MM.YYYY': 'ДД.ММ.ГГГГ',
      'DD/MM/YYYY': 'ДД/ММ/ГГГГ',
      'MM/DD/YYYY': 'ММ/ДД/ГГГГ',
      'DD-MM-YYYY': 'ДД-ММ-ГГГГ',
      'YYYY-MM-DD': 'ГГГГ-ММ-ДД',
      'DD MMM Weekday': 'ДД МЕС + день',
      'MMM DD Weekday': 'МЕС ДД + день',
    },
  },
};

export function watchFaceLocale(language) {
  assert(Object.hasOwn(locales, language), `Unsupported watch face locale: ${language}`);
  const locale = locales[language];
  return {
    ...locale,
    choiceName(name) {
      if (!locale.choices) return name;
      assert(Object.hasOwn(locale.choices, name), `Missing ${language} translation for ${name}`);
      return locale.choices[name];
    },
  };
}

export function installFilename(version) {
  const filename = `synthwave-angular-refined-customizable-v${version}.bin`;
  assert.equal(path.basename(filename), filename, 'Version must fit in an installation filename');
  return filename;
}
