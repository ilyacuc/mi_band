import assert from 'node:assert/strict';
import path from 'node:path';

const locales = {
  en: {
    name: 'Synthwave Angular Refined Custom',
    gradientName: 'Synthwave Angular Refined Gradient',
    faceIds: { cyan: '261219136', gradient: '261219138' },
    months: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
    calorieUnit: 'kcal',
    stepsCaption: 'STEPS',
  },
  ru: {
    name: 'Synthwave Angular Refined (Русский)',
    gradientName: 'Synthwave Angular Refined (Градиент, RU)',
    faceIds: { cyan: '261219137', gradient: '261219139' },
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

export function clockVariant(defaultClock = 'cyan') {
  const variants = {
    cyan: { choice: 'Cyan time', directory: '' },
    gradient: { choice: 'Gradient time', directory: 'gradient' },
  };
  assert(Object.hasOwn(variants, defaultClock), `Unsupported default clock: ${defaultClock}`);
  return variants[defaultClock];
}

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
