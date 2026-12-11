(function (root) {
  'use strict';

  const RESISTANCE_TO_OHM = Object.freeze({
    мкОм: 1e-6,
    'µΩ': 1e-6,
    мОм: 1e-3,
    'mΩ': 1e-3,
    Ом: 1,
    Ω: 1,
    кОм: 1e3,
    'kΩ': 1e3,
    МОм: 1e6,
    'MΩ': 1e6
  });

  const NAME_LABELS = Object.freeze({
    resistance: 'сопротивление', measuredTemperature: 'измеренная температура',
    referenceTemperature: 'опорная температура', alpha: 'ТКС', beta: 'квадратичный коэффициент',
    gamma: 'кубический коэффициент', coldResistance: 'холодное сопротивление',
    hotResistance: 'горячее сопротивление', coldTemperature: 'холодная температура',
    materialConstant: 'постоянная материала'
  });
  function labelFor(name) { return NAME_LABELS[name] || String(name); }

  function finite(value, name) {
    const n = Number(value);
    if (!Number.isFinite(n)) throw new RangeError(`${labelFor(name)}: значение должно быть конечным числом`);
    return n;
  }

  function resistanceToOhm(value, unit = 'Ом') {
    const factor = RESISTANCE_TO_OHM[unit];
    if (!factor) throw new RangeError(`Неподдерживаемая единица сопротивления: ${unit}`);
    const n = finite(value, 'сопротивление');
    if (n < 0) throw new RangeError('Сопротивление не может быть отрицательным');
    return n * factor;
  }

  function ohmToResistance(value, unit = 'Ом') {
    const factor = RESISTANCE_TO_OHM[unit];
    if (!factor) throw new RangeError(`Неподдерживаемая единица сопротивления: ${unit}`);
    return finite(value, 'сопротивление') / factor;
  }

  function temperatureToCelsius(value, unit = '°C') {
    const n = finite(value, 'температура');
    if (unit === '°C') {
      if (n < -273.15) throw new RangeError('Температура ниже абсолютного нуля');
      return n;
    }
    if (unit === 'K') {
      if (n < 0) throw new RangeError('Температура в кельвинах не может быть отрицательной');
      return n - 273.15;
    }
    throw new RangeError(`Неподдерживаемая единица температуры: ${unit}`);
  }

  function coefficientPerCelsius(value, unit = 'ppm/°C') {
    const n = finite(value, 'температурный коэффициент');
    if (unit === 'ppm/°C') return n / 1e6;
    if (unit === '1/°C') return n;
    throw new RangeError(`Неподдерживаемая единица температурного коэффициента: ${unit}`);
  }

  function seededRandom(seed) {
    let state = Number(seed) >>> 0;
    if (!state) state = 0x6d2b79f5;
    return () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 0x100000000;
    };
  }

  function normalQuantile(probability) {
    const p = Math.min(1 - Number.EPSILON, Math.max(Number.EPSILON, probability));
    const a = [-39.6968302866538, 220.946098424521, -275.928510446969,
      138.357751867269, -30.6647980661472, 2.50662827745924];
    const b = [-54.4760987982241, 161.585836858041, -155.698979859887,
      66.8013118877197, -13.2806815528857];
    const c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184,
      -2.54973253934373, 4.37466414146497, 2.93816398269878];
    const d = [0.00778469570904146, 0.32246712907004, 2.445134137143,
      3.75440866190742];
    if (p < 0.02425) {
      const q = Math.sqrt(-2 * Math.log(p));
      return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    if (p > 1 - 0.02425) {
      const q = Math.sqrt(-2 * Math.log(1 - p));
      return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    const q = p - 0.5, r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }

  function normalCdf(value) {
    const x = Math.abs(value) / Math.sqrt(2);
    const t = 1 / (1 + 0.3275911 * x);
    const erf = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t -
      0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
    return 0.5 * (1 + (value < 0 ? -erf : erf));
  }

  function cholesky(matrix) {
    const size = matrix.length, lower = Array.from({ length: size }, () => Array(size).fill(0));
    for (let row = 0; row < size; row++) {
      for (let column = 0; column <= row; column++) {
        let value = matrix[row][column];
        for (let index = 0; index < column; index++) value -= lower[row][index] * lower[column][index];
        if (row === column) {
          if (value < -1e-10) throw new RangeError('Корреляционная матрица должна быть положительно полуопределённой');
          lower[row][column] = Math.sqrt(Math.max(0, value));
        } else if (lower[column][column] > 1e-12) {
          lower[row][column] = value / lower[column][column];
        } else if (Math.abs(value) > 1e-10) {
          throw new RangeError('Корреляционная матрица должна быть положительно полуопределённой');
        }
      }
    }
    return lower;
  }

  function correlationFactor(matrix, size) {
    const correlations = matrix || Array.from({ length: size }, (_, row) =>
      Array.from({ length: size }, (_, column) => row === column ? 1 : 0));
    if (!Array.isArray(correlations) || correlations.length !== size ||
        correlations.some(row => !Array.isArray(row) || row.length !== size)) {
      throw new RangeError('Размерность корреляционной матрицы должна совпадать с числом неопределённых входных данных');
    }
    const normalized = correlations.map(row => row.map(entry => finite(entry, 'коэффициент корреляции')));
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        const value = normalized[i][j];
        if (value < -1 || value > 1) throw new RangeError('Коэффициенты корреляции должны быть в диапазоне от -1 до 1');
        if (Math.abs(value - normalized[j][i]) > 1e-10) throw new RangeError('Корреляционная матрица должна быть симметричной');
        if (i === j && Math.abs(value - 1) > 1e-10) throw new RangeError('Диагональные элементы корреляционной матрицы должны быть равны 1');
      }
    }
    return cholesky(normalized);
  }

  function randomNormal(random) {
    const first = Math.max(random(), Number.MIN_VALUE), second = random();
    return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * second);
  }

  function tablePointBounds(model) {
    if (!model || model.type !== 'table' || !Array.isArray(model.points) || model.points.length < 2) return null;
    const temperatures = model.points.map(point =>
      temperatureToCelsius(point.temperature, point.temperatureUnit || '°C'));
    return { minTemperatureC: Math.min(...temperatures), maxTemperatureC: Math.max(...temperatures) };
  }

  function tableUncertaintySummary(model) {
    if (!model || model.type !== 'table' || !Array.isArray(model.points)) return null;
    let pointsWithRatioUncertainty = 0;
    let pointsWithTemperatureUncertainty = 0;
    model.points.forEach((point, index) => {
      for (const [key, counter] of [
        ['resistanceRatioUncertainty', 'ratio'],
        ['temperatureUncertainty', 'temperature']
      ]) {
        const raw = point[key];
        if (raw === undefined || raw === null || raw === '') continue;
        const value = finite(raw, `точка таблицы ${index + 1}, ${key === 'resistanceRatioUncertainty' ? 'неопределённость отношения сопротивлений' : 'неопределённость температуры'}`);
        if (value < 0) throw new RangeError(`точка таблицы ${index + 1}: ${key === 'resistanceRatioUncertainty' ? 'неопределённость отношения сопротивлений' : 'неопределённость температуры'} не может быть отрицательной`);
        if (counter === 'ratio') pointsWithRatioUncertainty++;
        else pointsWithTemperatureUncertainty++;
      }
    });
    const declared = pointsWithRatioUncertainty > 0 || pointsWithTemperatureUncertainty > 0;
    return {
      assumption: declared ? 'declared-point-uncertainties' : 'exact-values',
      pointsWithRatioUncertainty,
      pointsWithTemperatureUncertainty,
      totalPoints: model.points.length,
      note: declared
        ? 'Для части точек таблицы заданы явные неопределённости; они распространяются Монте-Карло. Отсутствующие неопределённости не подставляются.'
        : 'Значения таблицы приняты точными: неопределённость материала не добавляется, пока она не задана для точек.'
    };
  }

  function materialRangeAssessment(model, temperatures) {
    const rows = (temperatures || []).map(item => typeof item === 'number'
      ? { label: 'температура', celsius: finite(item, 'температура') }
      : { label: item.label || 'температура', celsius: finite(item.celsius, 'температура') });
    const warnings = [];
    let minTemperatureC = null;
    let maxTemperatureC = null;
    let rangeSource = 'none';
    const hasConfirmedRange = model &&
      model.minTemperatureC !== null && model.minTemperatureC !== undefined &&
      model.maxTemperatureC !== null && model.maxTemperatureC !== undefined;
    if (hasConfirmedRange) {
      minTemperatureC = finite(model.minTemperatureC, 'минимальная температура материала');
      maxTemperatureC = finite(model.maxTemperatureC, 'максимальная температура материала');
      if (minTemperatureC > maxTemperatureC) {
        throw new RangeError('Минимум температурного диапазона материала превышает максимум');
      }
      rangeSource = 'confirmed';
    } else if (model && model.type === 'table') {
      const bounds = tablePointBounds(model);
      if (bounds) {
        minTemperatureC = bounds.minTemperatureC;
        maxTemperatureC = bounds.maxTemperatureC;
        rangeSource = 'table';
      }
    }
    if (minTemperatureC === null || maxTemperatureC === null) {
      warnings.push('Температурный диапазон применимости материала не подтверждён; расчёт выполнен как оценка, применимость модели к указанным температурам требует проверки.');
      return {
        status: 'unverified',
        rangeSource: 'none',
        minTemperatureC: null,
        maxTemperatureC: null,
        outsideTemperatures: [],
        warnings
      };
    }
    const outsideTemperatures = rows.filter(row =>
      row.celsius < minTemperatureC || row.celsius > maxTemperatureC);
    if (outsideTemperatures.length) {
      warnings.push(`Температура вне подтверждённого диапазона материала ${minTemperatureC}…${maxTemperatureC} °C (${outsideTemperatures.map(row => `${row.label} ${row.celsius} °C`).join(', ')}); применена экстраполяция модели, результат требует проверки.`);
      return {
        status: 'outside-confirmed-range',
        rangeSource,
        minTemperatureC,
        maxTemperatureC,
        outsideTemperatures,
        warnings
      };
    }
    return {
      status: rangeSource === 'table' ? 'bounded-by-table' : 'within-confirmed-range',
      rangeSource,
      minTemperatureC,
      maxTemperatureC,
      outsideTemperatures: [],
      warnings
    };
  }

  function prepareCustomDistribution(distribution, name, center, uncertainty) {
    const representation = distribution.mode || distribution.representation || 'standardized-offset';
    if (representation !== 'standardized-offset' && representation !== 'physical') {
      throw new RangeError(`пользовательское распределение для «${labelFor(name)}» имеет неподдерживаемое представление: ${representation}`);
    }
    const values = distribution.values;
    if (!Array.isArray(values) || !values.length) {
      throw new RangeError(`пользовательское распределение для «${labelFor(name)}» требует непустого массива значений`);
    }
    const entries = values.map((entry, index) => {
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new RangeError(`пользовательское распределение для «${labelFor(name)}»: элемент ${index + 1} должен быть объектом со значением и весом/вероятностью`);
      }
      const value = finite(entry.value, `значение пользовательского распределения ${index + 1} для «${labelFor(name)}»`);
      const rawWeight = entry.weight ?? entry.probability;
      if (rawWeight === undefined || rawWeight === null || rawWeight === '') {
        throw new RangeError(`пользовательское распределение для «${labelFor(name)}»: элемент ${index + 1} должен содержать вес или вероятность`);
      }
      const weight = finite(rawWeight, `вес пользовательского распределения ${index + 1} для «${labelFor(name)}»`);
      if (weight < 0) throw new RangeError('Вероятности пользовательского распределения не могут быть отрицательными');
      return { value, weight };
    });
    const weightSum = entries.reduce((sum, entry) => sum + entry.weight, 0);
    if (!(weightSum > 0)) throw new RangeError(`веса пользовательского распределения для «${labelFor(name)}» должны быть положительными`);
    if (Math.abs(weightSum - 1) > 1e-9) {
      throw new RangeError(`веса пользовательского распределения для «${labelFor(name)}» должны в сумме давать 1; получено ${weightSum}`);
    }
    let weightedMean = null;
    let weightedVariance = null;
    if (representation === 'standardized-offset') {
      weightedMean = entries.reduce((sum, entry) => sum + entry.weight * entry.value, 0);
      weightedVariance = entries.reduce((sum, entry) =>
        sum + entry.weight * (entry.value - weightedMean) ** 2, 0);
      if (Math.abs(weightedMean) > 1e-6) {
        throw new RangeError(`стандартизованные смещения для «${labelFor(name)}» должны иметь средневзвешенное значение 0; получено ${weightedMean}`);
      }
      if (Math.abs(weightedVariance - 1) > 1e-6) {
        throw new RangeError(`стандартизованные смещения для «${labelFor(name)}» должны иметь средневзвешенную дисперсию 1; получено ${weightedVariance}`);
      }
    }
    const minimum = distribution.minimum ?? distribution.min ?? null;
    const maximum = distribution.maximum ?? distribution.max ?? null;
    const lowerBound = minimum === null ? null : finite(minimum, `минимум пользовательского распределения для «${labelFor(name)}»`);
    const upperBound = maximum === null ? null : finite(maximum, `максимум пользовательского распределения для «${labelFor(name)}»`);
    if (lowerBound !== null && upperBound !== null && lowerBound > upperBound) {
      throw new RangeError(`границы пользовательского распределения для «${labelFor(name)}» некорректны`);
    }
    const absoluteValues = entries.map(entry => representation === 'standardized-offset'
      ? center + entry.value * uncertainty
      : entry.value);
    if (absoluteValues.some(value => !Number.isFinite(value))) {
      throw new RangeError(`пользовательское распределение для «${labelFor(name)}» даёт нечисловые значения`);
    }
    if (lowerBound !== null && absoluteValues.some(value => value < lowerBound)) {
      throw new RangeError(`пользовательское распределение для «${labelFor(name)}» выходит за нижнюю границу ${lowerBound}`);
    }
    if (upperBound !== null && absoluteValues.some(value => value > upperBound)) {
      throw new RangeError(`пользовательское распределение для «${labelFor(name)}» выходит за верхнюю границу ${upperBound}`);
    }
    return {
      sample: probability => {
        let cumulative = 0;
        for (const entry of entries) {
          cumulative += entry.weight;
          if (probability <= cumulative) {
            return representation === 'standardized-offset'
              ? center + entry.value * uncertainty
              : entry.value;
          }
        }
        const last = entries[entries.length - 1];
        return representation === 'standardized-offset' ? center + last.value * uncertainty : last.value;
      },
      metadata: {
        representation,
        pointCount: entries.length,
        weightSum,
        weightedMean,
        weightedVariance,
        minimum: lowerBound,
        maximum: upperBound
      }
    };
  }

  function prepareDistribution(input) {
    const center = finite(input.value, `значение для «${labelFor(input.name)}»`);
    const uncertainty = finite(input.uncertainty ?? 0, `неопределённость для «${labelFor(input.name)}»`);
    if (uncertainty < 0) throw new RangeError('Неопределённости не могут быть отрицательными');
    const distribution = input.distribution || { type: 'normal' };
    const type = distribution.type || 'normal';
    if (type === 'normal') {
      return {
        sample: gaussian => center + uncertainty * gaussian,
        metadata: { name: input.name, type: 'normal' }
      };
    }
    if (type === 'uniform' || type === 'rectangular') {
      const halfWidth = distribution.halfWidth === undefined
        ? Math.sqrt(3) * uncertainty
        : finite(distribution.halfWidth, `полуширина для «${labelFor(input.name)}»`);
      if (halfWidth < 0) throw new RangeError('Полуширина равномерного распределения не может быть отрицательной');
      return {
        sample: gaussian => center + halfWidth * (2 * normalCdf(gaussian) - 1),
        metadata: { name: input.name, type, halfWidth }
      };
    }
    if (type === 'custom') {
      const prepared = prepareCustomDistribution(distribution, input.name, center, uncertainty);
      return {
        sample: gaussian => prepared.sample(normalCdf(gaussian)),
        metadata: { name: input.name, type: 'custom', ...prepared.metadata }
      };
    }
    throw new RangeError(`Неподдерживаемое распределение входных данных: ${type}`);
  }

  function sampleInput(input, gaussian) {
    return prepareDistribution(input).sample(gaussian);
  }

  function quantile(sorted, probability) {
    const position = (sorted.length - 1) * probability;
    const lower = Math.floor(position), upper = Math.ceil(position);
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
  }

  function monteCarloUncertainty(options) {
    const inputs = options.inputs;
    if (!Array.isArray(inputs) || !inputs.length || typeof options.evaluate !== 'function') {
      throw new TypeError('Метод Монте-Карло требует неопределённых входных данных и функции вычисления');
    }
    const iterations = Number(options.iterations ?? 100000);
    if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 1000000) {
      throw new RangeError('Число итераций Монте-Карло должно быть целым от 10000 до 1000000');
    }
    const seed = Number(options.seed ?? 1);
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Начальное число Монте-Карло должно быть беззнаковым 32-битным целым');
    const coverageProbability = finite(options.coverageProbability ?? 0.95, 'доверительная вероятность');
    if (coverageProbability <= 0 || coverageProbability >= 1) throw new RangeError('Доверительная вероятность должна быть между 0 и 1');
    const coverageFactor = finite(options.coverageFactor ?? 2, 'коэффициент охвата');
    if (coverageFactor <= 0) throw new RangeError('Коэффициент охвата должен быть больше нуля');
    const factor = correlationFactor(options.correlations, inputs.length);
    const prepared = inputs.map(prepareDistribution);
    const names = inputs.map(input => input.name);
    const random = seededRandom(seed), outputs = [], blockCount = Math.min(10, Math.floor(iterations / 1000));
    const blocks = Array.from({ length: blockCount }, () => []);
    const inputSums = Array(inputs.length).fill(0);
    const inputSquares = Array(inputs.length).fill(0);
    const inputPairSums = Array.from({ length: inputs.length }, () => Array(inputs.length).fill(0));
    let rejected = 0;
    for (let iteration = 0; iteration < iterations; iteration++) {
      const independent = inputs.map(() => randomNormal(random));
      const correlated = inputs.map((_, row) =>
        factor[row].reduce((sum, value, column) => sum + value * independent[column], 0));
      const sampled = prepared.map((distribution, index) => distribution.sample(correlated[index]));
      let result;
      try {
        result = Number(options.evaluate(Object.fromEntries(names.map((name, index) => [name, sampled[index]]))));
      } catch (error) {
        if (error instanceof RangeError) {
          rejected++;
          continue;
        }
        throw error;
      }
      if (!Number.isFinite(result)) {
        rejected++;
        continue;
      }
      outputs.push(result);
      blocks[Math.min(blockCount - 1, Math.floor(iteration / iterations * blockCount))].push(result);
      for (let first = 0; first < sampled.length; first++) {
        inputSums[first] += sampled[first];
        inputSquares[first] += sampled[first] ** 2;
        for (let second = first + 1; second < sampled.length; second++) {
          inputPairSums[first][second] += sampled[first] * sampled[second];
        }
      }
    }
    if (outputs.length < 2) throw new RangeError('Метод Монте-Карло отклонил слишком много физически недопустимых выборок');
    const accepted = outputs.length;
    const mean = outputs.reduce((sum, value) => sum + value, 0) / accepted;
    const variance = outputs.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (accepted - 1);
    const standardUncertainty = Math.sqrt(variance);
    const ordered = [...outputs].sort((a, b) => a - b);
    const alpha = (1 - coverageProbability) / 2;
    const lower = quantile(ordered, alpha), upper = quantile(ordered, 1 - alpha);
    const recent = blocks.slice(-3).filter(block => block.length > 1);
    const summaries = recent.map(block => {
      const average = block.reduce((sum, value) => sum + value, 0) / block.length;
      const spread = Math.sqrt(block.reduce((sum, value) => sum + (value - average) ** 2, 0) / (block.length - 1));
      const sortedBlock = [...block].sort((a, b) => a - b);
      return {
        mean: average,
        standardUncertainty: spread,
        coverageInterval: {
          lower: quantile(sortedBlock, alpha),
          upper: quantile(sortedBlock, 1 - alpha)
        }
      };
    });
    const relativeDifference = (a, b) => Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), Number.EPSILON);
    const meanStable = summaries.length === 3 &&
      relativeDifference(summaries[0].mean, summaries[1].mean) < 0.01 &&
      relativeDifference(summaries[1].mean, summaries[2].mean) < 0.01;
    const uncertaintyStable = summaries.length === 3 &&
      relativeDifference(summaries[0].standardUncertainty, summaries[1].standardUncertainty) < 0.05 &&
      relativeDifference(summaries[1].standardUncertainty, summaries[2].standardUncertainty) < 0.05;
    const coverageStable = summaries.length === 3 &&
      relativeDifference(summaries[0].coverageInterval.lower, summaries[1].coverageInterval.lower) < 0.05 &&
      relativeDifference(summaries[1].coverageInterval.lower, summaries[2].coverageInterval.lower) < 0.05 &&
      relativeDifference(summaries[0].coverageInterval.upper, summaries[1].coverageInterval.upper) < 0.05 &&
      relativeDifference(summaries[1].coverageInterval.upper, summaries[2].coverageInterval.upper) < 0.05;
    const convergence = meanStable && uncertaintyStable && coverageStable;
    const inputMeans = inputSums.map(sum => sum / accepted);
    const inputVariances = inputSquares.map((sum, index) => Math.max(0, sum / accepted - inputMeans[index] ** 2));
    const actualCorrelations = names.map((_, first) => names.map((__, second) => {
      if (first === second) return 1;
      const pair = first < second ? inputPairSums[first][second] : inputPairSums[second][first];
      const covariance = pair / accepted - inputMeans[first] * inputMeans[second];
      const denominator = Math.sqrt(inputVariances[first] * inputVariances[second]);
      return denominator > 0 ? covariance / denominator : 0;
    }));
    const targetCorrelations = options.correlations || null;
    const correlationWarnings = [];
    if (prepared.some(distribution => distribution.metadata.type !== 'normal')) {
      correlationWarnings.push('Для распределений, отличных от нормального, гауссова копула не гарантирует точное воспроизведение заданной корреляции Пирсона; ниже показана фактическая корреляция выборки.');
    }
    if (targetCorrelations) {
      for (let first = 0; first < names.length; first++) {
        for (let second = first + 1; second < names.length; second++) {
          const target = Number(targetCorrelations[first]?.[second] ?? 0);
          const actual = actualCorrelations[first][second];
          if (Math.abs(actual - target) > 0.1) {
            correlationWarnings.push(`Фактическая корреляция ${names[first]}/${names[second]} ${actual.toFixed(4)} отличается от заданной ${target.toFixed(4)}.`);
          }
        }
      }
    }
    return {
      method: 'monte-carlo',
      estimate: mean,
      standardUncertainty,
      expandedUncertainty: coverageFactor * standardUncertainty,
      coverageFactor,
      coverageProbability,
      coverageInterval: { lower, upper },
      iterations,
      acceptedSamples: accepted,
      rejectedSamples: rejected,
      rejectedFraction: rejected / iterations,
      seed,
      converged: convergence,
      convergenceCheck: {
        blockCount,
        lastBlocks: summaries,
        relativeMeanTolerance: 0.01,
        relativeUncertaintyTolerance: 0.05,
        coverageIntervalTolerance: 0.05,
        meanStable,
        uncertaintyStable,
        coverageStable
      },
      distributions: prepared.map(distribution => distribution.metadata),
      correlations: targetCorrelations,
      targetCorrelations,
      actualCorrelations,
      correlationMethod: 'gaussian-copula',
      correlationWarnings
    };
  }

  function linearResistanceCorrection(input) {
    const resistanceOhm = resistanceToOhm(input.resistance, input.resistanceUnit);
    if (resistanceOhm <= 0) throw new RangeError('Сопротивление должно быть больше нуля');

    const measuredC = temperatureToCelsius(input.measuredTemperature, input.measuredTemperatureUnit);
    const referenceC = temperatureToCelsius(input.referenceTemperature, input.referenceTemperatureUnit);
    const model = input.model || {
      type: 'linear',
      alpha: input.coefficient,
      coefficientUnit: input.coefficientUnit || 'ppm/°C',
      referenceTemperature: referenceC
    };
    const modelReferenceC = model.referenceTemperature ?? referenceC;
    const rangeAssessment = materialRangeAssessment(model, [
      { label: 'измеренная температура', celsius: measuredC },
      { label: 'опорная температура', celsius: referenceC }
    ]);
    const tableUncertainty = tableUncertaintySummary(model);
    const measuredFactor = materialModelEvaluation({
      model,
      referenceTemperature: modelReferenceC,
      temperature: measuredC
    }).factor;
    const referenceFactor = materialModelEvaluation({
      model,
      referenceTemperature: modelReferenceC,
      temperature: referenceC
    }).factor;
    const denominator = measuredFactor / referenceFactor;
    if (!Number.isFinite(denominator) || denominator <= 0) throw new RangeError('Отношение модели материала должно быть больше нуля');
    const alpha = model.alpha === null || model.alpha === undefined
      ? null
      : coefficientPerCelsius(model.alpha, model.coefficientUnit || input.coefficientUnit || 'ppm/°C');
    const reverse = input.direction === 'reference_to_measured';
    const resultOhm = reverse ? resistanceOhm * denominator : resistanceOhm / denominator;
    if (!Number.isFinite(resultOhm) || resultOhm <= 0) {
      throw new RangeError('Рассчитанное сопротивление некорректно');
    }

    const referenceResistanceOhm = reverse ? resistanceOhm : resultOhm;
    let uncertaintyResult = null;
    if (input.uncertainty) {
      const method = input.uncertainty.method || 'auto';
      if ((method === 'auto' && model.type === 'linear') || method === 'gum') {
        if (model.type === 'table') throw new RangeError('Аналитическое распространение неопределённости недоступно для табличных моделей');
        uncertaintyResult = correctionUncertainty({
          resistanceOhm,
          measuredC,
          referenceC,
          alpha: alpha ?? 0,
          modelType: model.type,
          modelReferenceC,
          beta: model.beta ?? 0,
          gamma: model.gamma ?? 0,
          direction: input.direction,
          ...input.uncertainty
        });
      } else if (method === 'auto' || method === 'monte-carlo') {
        const names = ['resistance', 'measuredTemperature', 'referenceTemperature', 'alpha'];
        const inputValues = [resistanceOhm, measuredC, referenceC, alpha ?? 0];
        const inputUncertainties = [
          input.uncertainty.uResistanceOhm ?? 0,
          input.uncertainty.uMeasuredCelsius ?? 0,
          input.uncertainty.uReferenceCelsius ?? 0,
          input.uncertainty.uAlphaPerCelsius ?? 0
        ];
        if (model.type === 'polynomial') {
          names.push('beta', 'gamma');
          inputValues.push(model.beta ?? 0, model.gamma ?? 0);
          inputUncertainties.push(input.uncertainty.uBeta ?? 0, input.uncertainty.uGamma ?? 0);
        }
        const tablePointInputs = [];
        if (model.type === 'table') {
          model.points.forEach((point, index) => {
            const ratioUncertainty = point.resistanceRatioUncertainty;
            if (ratioUncertainty !== undefined && ratioUncertainty !== null && ratioUncertainty !== '') {
              const value = finite(ratioUncertainty, `точка таблицы ${index + 1}: неопределённость отношения сопротивлений`);
              if (value < 0) throw new RangeError('Неопределённости точек таблицы не могут быть отрицательными');
              names.push(`tableRatio_${index}`);
              inputValues.push(finite(point.resistanceRatio, `точка таблицы ${index + 1}: отношение сопротивлений`));
              inputUncertainties.push(value);
              tablePointInputs.push({ kind: 'ratio', index });
            }
            const temperatureUncertainty = point.temperatureUncertainty;
            if (temperatureUncertainty !== undefined && temperatureUncertainty !== null && temperatureUncertainty !== '') {
              const value = finite(temperatureUncertainty, `точка таблицы ${index + 1}: неопределённость температуры`);
              if (value < 0) throw new RangeError('Неопределённости точек таблицы не могут быть отрицательными');
              names.push(`tableTemperature_${index}`);
              inputValues.push(finite(point.temperature, `точка таблицы ${index + 1}: температура`));
              inputUncertainties.push(value);
              tablePointInputs.push({ kind: 'temperature', index });
            }
          });
        }
        const covariancePairs = model.type === 'polynomial'
          ? [
            ['resistance', 'measuredTemperature', 'resistanceMeasuredTemperature'],
            ['resistance', 'referenceTemperature', 'resistanceReferenceTemperature'],
            ['resistance', 'alpha', 'resistanceAlpha'],
            ['resistance', 'beta', 'resistanceBeta'],
            ['resistance', 'gamma', 'resistanceGamma'],
            ['measuredTemperature', 'referenceTemperature', 'measuredReferenceTemperature'],
            ['measuredTemperature', 'alpha', 'measuredTemperatureAlpha'],
            ['measuredTemperature', 'beta', 'measuredTemperatureBeta'],
            ['measuredTemperature', 'gamma', 'measuredTemperatureGamma'],
            ['referenceTemperature', 'alpha', 'referenceTemperatureAlpha'],
            ['referenceTemperature', 'beta', 'referenceTemperatureBeta'],
            ['referenceTemperature', 'gamma', 'referenceTemperatureGamma'],
            ['alpha', 'beta', 'alphaBeta'],
            ['alpha', 'gamma', 'alphaGamma'],
            ['beta', 'gamma', 'betaGamma']
          ]
          : [
            ['resistance', 'measuredTemperature', 'resistanceMeasuredTemperature'],
            ['resistance', 'referenceTemperature', 'resistanceReferenceTemperature'],
            ['resistance', 'alpha', 'resistanceAlpha'],
            ['measuredTemperature', 'referenceTemperature', 'measuredReferenceTemperature'],
            ['measuredTemperature', 'alpha', 'measuredTemperatureAlpha'],
            ['referenceTemperature', 'alpha', 'referenceTemperatureAlpha']
          ];
        const correlationMatrix = names.map((first, i) => names.map((second, j) => {
          if (i === j) return 1;
          const pair = covariancePairs.find(([a, b]) => (a === first && b === second) || (a === second && b === first));
          if (!pair) return 0;
          const covariance = input.uncertainty.covariances?.[pair[2]];
          if (covariance === undefined || covariance === null || covariance === '') return 0;
          const scale = inputUncertainties[i] * inputUncertainties[j];
          if (scale === 0) {
            if (Number(covariance) !== 0) throw new RangeError(`ковариация ${labelFor(first)}/${labelFor(second)} требует ненулевых неопределённостей`);
            return 0;
          }
          return Number(covariance) / scale;
        }));
        const sampled = monteCarloUncertainty({
          inputs: names.map((name, index) => ({
            name,
            value: inputValues[index],
            uncertainty: inputUncertainties[index],
            distribution: input.uncertainty.distributions?.[name] || { type: 'normal' }
          })),
          correlations: correlationMatrix,
          iterations: input.uncertainty.iterations,
          seed: input.uncertainty.seed,
          coverageProbability: input.uncertainty.coverageProbability,
          coverageFactor: input.uncertainty.coverageFactor,
          evaluate: values => {
            const sampledModel = {
              ...model,
              alpha: values.alpha,
              coefficientUnit: '1/°C',
              beta: values.beta ?? model.beta ?? 0,
              gamma: values.gamma ?? model.gamma ?? 0
            };
            if (model.type === 'table') {
              sampledModel.points = model.points.map((point, index) => {
                const next = { ...point };
                if (values[`tableRatio_${index}`] !== undefined) next.resistanceRatio = values[`tableRatio_${index}`];
                if (values[`tableTemperature_${index}`] !== undefined) next.temperature = values[`tableTemperature_${index}`];
                return next;
              });
            }
            const ratio = materialModelEvaluation({
              model: sampledModel,
              referenceTemperature: modelReferenceC,
              temperature: values.measuredTemperature
            }).factor / materialModelEvaluation({
              model: sampledModel,
              referenceTemperature: modelReferenceC,
              temperature: values.referenceTemperature
            }).factor;
            return reverse ? values.resistance * ratio : values.resistance / ratio;
          }
        });
        uncertaintyResult = {
          ...sampled,
          standardUncertaintyOhm: sampled.standardUncertainty,
          covarianceUsed: correlationMatrix.some((row, i) => row.some((value, j) => i !== j && value !== 0)),
          tablePointUncertaintiesUsed: tablePointInputs.length
        };
      } else {
        throw new RangeError('Метод неопределённости должен быть auto, gum или monte-carlo');
      }
    }

    return {
      resultOhm,
      referenceResistanceOhm,
      deltaResistanceOhm: resultOhm - resistanceOhm,
      relativeChangePercent: (resultOhm - resistanceOhm) / resistanceOhm * 100,
      alphaPerCelsius: alpha,
      coefficientPpmPerCelsius: alpha === null ? null : alpha * 1e6,
      measuredC,
      referenceC,
      denominator,
      modelType: model.type,
      materialRangeStatus: rangeAssessment.status,
      materialRangeWarnings: rangeAssessment.warnings,
      materialRange: {
        status: rangeAssessment.status,
        source: rangeAssessment.rangeSource,
        minTemperatureC: rangeAssessment.minTemperatureC,
        maxTemperatureC: rangeAssessment.maxTemperatureC,
        outsideTemperatures: rangeAssessment.outsideTemperatures,
        warnings: rangeAssessment.warnings
      },
      materialTableAssumption: tableUncertainty ? tableUncertainty.assumption : null,
      materialTableUncertainty: tableUncertainty,
      standardUncertaintyOhm: uncertaintyResult?.standardUncertaintyOhm ?? null,
      expandedUncertaintyOhm: uncertaintyResult?.expandedUncertaintyOhm ?? uncertaintyResult?.expandedUncertainty ?? null,
      relativeStandardUncertaintyPercent: uncertaintyResult?.standardUncertaintyOhm === undefined
        ? null : uncertaintyResult.standardUncertaintyOhm / resultOhm * 100,
      relativeExpandedUncertaintyPercent: uncertaintyResult?.expandedUncertaintyOhm === undefined && uncertaintyResult?.expandedUncertainty === undefined
        ? null : (uncertaintyResult.expandedUncertaintyOhm ?? uncertaintyResult.expandedUncertainty) / resultOhm * 100,
      uncertainty: uncertaintyResult,
      uncertaintyMethod: uncertaintyResult?.method ?? null,
      covarianceUsed: uncertaintyResult?.covarianceUsed ?? false,
      formula: model.type === 'table'
        ? 'R(T)/R(Tref) получено линейной интерполяцией табличных данных материала'
        : model.type === 'polynomial'
          ? 'R(T) = Rref × [1 + αΔT + βΔT² + γΔT³]'
          : reverse
            ? 'Rt = Rref × [1 + α × (Tt − Tref)]'
            : 'Rref = Rt / [1 + α × (Tt − Tref)]'
    };
  }

  function addCovarianceVariance(variance, derivatives, covariances, pairs) {
    let used = false;
    for (const [first, second, key] of pairs) {
      const covariance = covariances?.[key];
      if (covariance === undefined || covariance === null || covariance === '') continue;
      const value = finite(covariance, `ковариация ${labelFor(first)}/${labelFor(second)}`);
      variance += 2 * derivatives[first] * derivatives[second] * value;
      used = true;
    }
    return { variance, used };
  }

  function validateCovarianceMatrix(uncertainties, covariances, pairs) {
    const names = Object.keys(uncertainties);
    const matrix = names.map((name, row) => names.map((other, column) => {
      if (row === column) return uncertainties[name] ** 2;
      const pair = pairs.find(([first, second]) =>
        (first === name && second === other) || (first === other && second === name));
      const raw = pair ? covariances?.[pair[2]] : 0;
      const covariance = raw === undefined || raw === null || raw === '' ? 0 : finite(raw, 'ковариация');
      const limit = uncertainties[name] * uncertainties[other];
      if (Math.abs(covariance) > limit + 1e-12 * Math.max(1, limit)) {
        throw new RangeError(`ковариация ${labelFor(name)}/${labelFor(other)} превышает произведение стандартных неопределённостей`);
      }
      return covariance;
    }));
    const scale = Math.max(...matrix.flat().map(Math.abs), 1);
    const normalized = matrix.map((row, i) => row.map((value, j) => {
      const denominator = Math.sqrt(matrix[i][i] * matrix[j][j]);
      if (denominator === 0) {
        if (Math.abs(value) > 1e-12 * scale) throw new RangeError('Ковариационная матрица не является положительно полуопределённой');
        return i === j ? 1 : 0;
      }
      return value / denominator;
    }));
    cholesky(normalized);
  }

  function correctionUncertainty(input) {
    const uR = finite(input.uResistanceOhm ?? 0, 'неопределённость сопротивления');
    const uT = finite(input.uMeasuredCelsius ?? 0, 'неопределённость измеренной температуры');
    const uRef = finite(input.uReferenceCelsius ?? 0, 'неопределённость опорной температуры');
    const uAlpha = finite(input.uAlphaPerCelsius ?? 0, 'неопределённость ТКС');
    if ([uR, uT, uRef, uAlpha].some(value => value < 0)) throw new RangeError('Неопределённости не могут быть отрицательными');
    const delta = input.measuredC - input.referenceC;
    const d = 1 + input.alpha * delta;
    if (!Number.isFinite(d) || d <= 0) throw new RangeError('Знаменатель линейной модели должен быть больше нуля');

    const reverse = input.direction === 'reference_to_measured';
    if (input.modelType === 'polynomial') {
      const inputs = [
        ['resistance', input.resistanceOhm, input.uResistanceOhm ?? 0],
        ['measuredTemperature', input.measuredC, input.uMeasuredCelsius ?? 0],
        ['referenceTemperature', input.referenceC, input.uReferenceCelsius ?? 0],
        ['alpha', input.alpha, input.uAlphaPerCelsius ?? 0],
        ['beta', input.beta, input.uBeta ?? 0],
        ['gamma', input.gamma, input.uGamma ?? 0]
      ];
      if (inputs.some(([, , uncertainty]) => finite(uncertainty, 'неопределённость входных данных') < 0)) {
        throw new RangeError('Неопределённости не могут быть отрицательными');
      }
      validateCovarianceMatrix({
        resistance: finite(input.uResistanceOhm ?? 0, 'неопределённость сопротивления'),
        measuredTemperature: finite(input.uMeasuredCelsius ?? 0, 'неопределённость измеренной температуры'),
        referenceTemperature: finite(input.uReferenceCelsius ?? 0, 'неопределённость опорной температуры'),
        alpha: finite(input.uAlphaPerCelsius ?? 0, 'неопределённость ТКС'),
        beta: finite(input.uBeta ?? 0, 'неопределённость квадратичного коэффициента'),
        gamma: finite(input.uGamma ?? 0, 'неопределённость кубического коэффициента')
      }, input.covariances, [
        ['resistance', 'measuredTemperature', 'resistanceMeasuredTemperature'],
        ['resistance', 'referenceTemperature', 'resistanceReferenceTemperature'],
        ['resistance', 'alpha', 'resistanceAlpha'],
        ['resistance', 'beta', 'resistanceBeta'],
        ['resistance', 'gamma', 'resistanceGamma'],
        ['measuredTemperature', 'referenceTemperature', 'measuredReferenceTemperature'],
        ['measuredTemperature', 'alpha', 'measuredTemperatureAlpha'],
        ['measuredTemperature', 'beta', 'measuredTemperatureBeta'],
        ['measuredTemperature', 'gamma', 'measuredTemperatureGamma'],
        ['referenceTemperature', 'alpha', 'referenceTemperatureAlpha'],
        ['referenceTemperature', 'beta', 'referenceTemperatureBeta'],
        ['referenceTemperature', 'gamma', 'referenceTemperatureGamma'],
        ['alpha', 'beta', 'alphaBeta'],
        ['alpha', 'gamma', 'alphaGamma'],
        ['beta', 'gamma', 'betaGamma']
      ]);
      const values = inputs.map(([, value]) => value);
      const output = values => {
        const [resistanceOhm, measuredC, referenceC, alpha, beta, gamma] = values;
        const model = {
          type: 'polynomial',
          alpha,
          coefficientUnit: '1/°C',
          beta,
          gamma,
          referenceTemperature: input.modelReferenceC
        };
        const ratio = materialModelEvaluation({
          model, referenceTemperature: input.modelReferenceC, temperature: measuredC
        }).factor / materialModelEvaluation({
          model, referenceTemperature: input.modelReferenceC, temperature: referenceC
        }).factor;
        return reverse ? resistanceOhm * ratio : resistanceOhm / ratio;
      };
      const derivatives = {};
      for (let index = 0; index < inputs.length; index++) {
        const [, value] = inputs[index];
        const step = Math.sqrt(Number.EPSILON) * Math.max(Math.abs(value), 1);
        const plus = values.slice(), minus = values.slice();
        plus[index] += step;
        minus[index] -= step;
        if (index === 0 && minus[index] <= 0) minus[index] = value;
        derivatives[inputs[index][0]] = (output(plus) - output(minus)) / (plus[index] - minus[index]);
      }
      let variance = inputs.reduce((sum, [name, , uncertainty]) =>
        sum + (derivatives[name] * Number(uncertainty || 0)) ** 2, 0);
      const covarianceResult = addCovarianceVariance(variance, derivatives, input.covariances, [
        ['resistance', 'measuredTemperature', 'resistanceMeasuredTemperature'],
        ['resistance', 'referenceTemperature', 'resistanceReferenceTemperature'],
        ['resistance', 'alpha', 'resistanceAlpha'],
        ['resistance', 'beta', 'resistanceBeta'],
        ['resistance', 'gamma', 'resistanceGamma'],
        ['measuredTemperature', 'referenceTemperature', 'measuredReferenceTemperature'],
        ['measuredTemperature', 'alpha', 'measuredTemperatureAlpha'],
        ['measuredTemperature', 'beta', 'measuredTemperatureBeta'],
        ['measuredTemperature', 'gamma', 'measuredTemperatureGamma'],
        ['referenceTemperature', 'alpha', 'referenceTemperatureAlpha'],
        ['referenceTemperature', 'beta', 'referenceTemperatureBeta'],
        ['referenceTemperature', 'gamma', 'referenceTemperatureGamma'],
        ['alpha', 'beta', 'alphaBeta'],
        ['alpha', 'gamma', 'alphaGamma'],
        ['beta', 'gamma', 'betaGamma']
      ]);
      variance = covarianceResult.variance;
      if (!Number.isFinite(variance) || variance < 0) throw new RangeError('Неопределённость полиномиальной модели некорректна');
      const standardUncertaintyOhm = Math.sqrt(variance);
      const coverageFactor = finite(input.coverageFactor ?? 2, 'коэффициент охвата');
      if (coverageFactor <= 0) throw new RangeError('Коэффициент охвата должен быть больше нуля');
      return {
        method: 'gum', estimate: null, standardUncertaintyOhm,
        expandedUncertaintyOhm: coverageFactor * standardUncertaintyOhm,
        coverageFactor, coverageProbability: null, coverageInterval: null,
        relativeStandardUncertainty: null, relativeExpandedUncertainty: null,
        derivatives, covarianceUsed: covarianceResult.used
      };
    }
    validateCovarianceMatrix({
      resistance: uR,
      measuredTemperature: uT,
      referenceTemperature: uRef,
      alpha: uAlpha
    }, input.covariances, [
      ['resistance', 'measuredTemperature', 'resistanceMeasuredTemperature'],
      ['resistance', 'referenceTemperature', 'resistanceReferenceTemperature'],
      ['resistance', 'alpha', 'resistanceAlpha'],
      ['measuredTemperature', 'referenceTemperature', 'measuredReferenceTemperature'],
      ['measuredTemperature', 'alpha', 'measuredTemperatureAlpha'],
      ['referenceTemperature', 'alpha', 'referenceTemperatureAlpha']
    ]);
    const derivatives = reverse
      ? {
          resistance: d,
          measuredTemperature: input.resistanceOhm * input.alpha,
          referenceTemperature: -input.resistanceOhm * input.alpha,
          alpha: input.resistanceOhm * delta
        }
      : {
          resistance: 1 / d,
          measuredTemperature: -input.resistanceOhm * input.alpha / (d * d),
          referenceTemperature: input.resistanceOhm * input.alpha / (d * d),
          alpha: -input.resistanceOhm * delta / (d * d)
        };
    const independentVariance =
      (derivatives.resistance * uR) ** 2 +
      (derivatives.measuredTemperature * uT) ** 2 +
      (derivatives.referenceTemperature * uRef) ** 2 +
      (derivatives.alpha * uAlpha) ** 2;
    const covarianceResult = addCovarianceVariance(independentVariance, derivatives, input.covariances, [
      ['resistance', 'measuredTemperature', 'resistanceMeasuredTemperature'],
      ['resistance', 'referenceTemperature', 'resistanceReferenceTemperature'],
      ['resistance', 'alpha', 'resistanceAlpha'],
      ['measuredTemperature', 'referenceTemperature', 'measuredReferenceTemperature'],
      ['measuredTemperature', 'alpha', 'measuredTemperatureAlpha'],
      ['referenceTemperature', 'alpha', 'referenceTemperatureAlpha']
    ]);
    const variance = covarianceResult.variance;
    if (!Number.isFinite(variance) || variance < 0) throw new RangeError('Ковариационная матрица даёт некорректную неопределённость');
    const standardUncertaintyOhm = Math.sqrt(variance);
    const coverageFactor = finite(input.coverageFactor ?? 2, 'коэффициент охвата');
    if (coverageFactor <= 0) throw new RangeError('Коэффициент охвата должен быть больше нуля');
    return {
      method: 'gum', estimate: null, standardUncertaintyOhm,
      expandedUncertaintyOhm: coverageFactor * standardUncertaintyOhm,
      coverageFactor, coverageProbability: null, coverageInterval: null,
      relativeStandardUncertainty: null, relativeExpandedUncertainty: null,
      derivatives, covarianceUsed: covarianceResult.used
    };
  }

  function materialModelEvaluation(input) {
    const model = input.model || { type: 'linear', alpha: input.coefficient, coefficientUnit: input.coefficientUnit || 'ppm/°C' };
    const referenceC = temperatureToCelsius(input.referenceTemperature, input.temperatureUnit || '°C');
    const temperatureC = temperatureToCelsius(input.temperature, input.temperatureUnit || '°C');
    const delta = temperatureC - referenceC;
    const rangeAssessment = materialRangeAssessment(model, [
      { label: 'опорная температура', celsius: referenceC },
      { label: 'расчётная температура', celsius: temperatureC }
    ]);
    const tableUncertainty = tableUncertaintySummary(model);
    let factor;
    if (model.type === 'linear' || model.type === 'polynomial') {
      const alpha = coefficientPerCelsius(model.alpha ?? input.coefficient, model.coefficientUnit || input.coefficientUnit || 'ppm/°C');
      const beta = finite(model.beta ?? 0, 'квадратичный коэффициент');
      const gamma = finite(model.gamma ?? 0, 'кубический коэффициент');
      factor = 1 + alpha * delta + beta * delta ** 2 + gamma * delta ** 3;
    } else if (model.type === 'table') {
      if (!Array.isArray(model.points) || model.points.length < 2) throw new RangeError('Табличная модель требует не менее двух точек');
      const points = model.points.map(point => ({
        temperature: temperatureToCelsius(point.temperature, point.temperatureUnit || '°C'),
        ratio: finite(point.resistanceRatio, 'отношение сопротивлений')
      })).sort((a, b) => a.temperature - b.temperature);
      if (points.some(point => point.ratio <= 0)) throw new RangeError('Отношения сопротивлений должны быть больше нуля');
      if (points.some((point, index) => index > 0 && point.temperature === points[index - 1].temperature)) {
        throw new RangeError('Температуры в табличной модели не должны повторяться');
      }
      const interpolate = temperature => {
        if (temperature <= points[0].temperature) {
          const left = points[0], right = points[1];
          const fraction = (temperature - left.temperature) / (right.temperature - left.temperature);
          return left.ratio + fraction * (right.ratio - left.ratio);
        }
        if (temperature >= points[points.length - 1].temperature) {
          const left = points[points.length - 2], right = points[points.length - 1];
          const fraction = (temperature - left.temperature) / (right.temperature - left.temperature);
          return left.ratio + fraction * (right.ratio - left.ratio);
        }
        const upper = points.findIndex(point => point.temperature >= temperature);
        const left = points[upper - 1], right = points[upper];
        const fraction = (temperature - left.temperature) / (right.temperature - left.temperature);
        return left.ratio + fraction * (right.ratio - left.ratio);
      };
      factor = interpolate(temperatureC) / interpolate(referenceC);
    } else {
      throw new RangeError('Неподдерживаемая модель зависимости сопротивления от температуры');
    }
    if (!Number.isFinite(factor) || factor <= 0) {
      if (model.type === 'linear' || model.type === 'polynomial') {
        throw new RangeError('Знаменатель модели материала должен быть больше нуля');
      }
      throw new RangeError('Модель материала вернула неположительное отношение сопротивлений');
    }
    return {
      factor,
      referenceTemperatureCelsius: referenceC,
      temperatureCelsius: temperatureC,
      modelType: model.type,
      rangeAssessment,
      tableAssumption: tableUncertainty ? tableUncertainty.assumption : null,
      tableUncertainty
    };
  }

  function twoPointTcr(points) {
    if (!Array.isArray(points) || points.length !== 2) throw new RangeError('Требуются ровно две точки');
    const [p1, p2] = points;
    const t1 = temperatureToCelsius(p1.temperature, p1.temperatureUnit || '°C');
    const t2 = temperatureToCelsius(p2.temperature, p2.temperatureUnit || '°C');
    const r1 = resistanceToOhm(p1.resistance, p1.resistanceUnit || 'Ом');
    const r2 = resistanceToOhm(p2.resistance, p2.resistanceUnit || 'Ом');
    if (r1 <= 0 || r2 <= 0) throw new RangeError('Оба сопротивления должны быть больше нуля');
    if (t1 === t2) throw new RangeError('Температуры измерений должны различаться');
    const alpha = (r2 - r1) / (r1 * (t2 - t1));
    if (!Number.isFinite(alpha)) throw new RangeError('Рассчитанный коэффициент некорректен');
    const result = {
      alphaPerCelsius: alpha,
      coefficientPpmPerCelsius: alpha * 1e6,
      referenceResistanceOhm: r1,
      referenceTemperatureCelsius: t1,
      secondResistanceOhm: r2,
      secondTemperatureCelsius: t2,
      temperatureDifferenceCelsius: t2 - t1,
      pointCount: 2,
      statisticsAvailable: false
    };
    if (!points[0].uncertainty && !points[1].uncertainty) return result;
    /* GUM propagation for alpha = (R2-R1)/(R1*(T2-T1)) with independent inputs. */
    const u = {
      r1: finite(points[0].uncertainty ?? 0, 'неопределённость первого сопротивления'),
      t1: finite(points[0].temperatureUncertainty ?? 0, 'неопределённость первой температуры'),
      r2: finite(points[1].uncertainty ?? 0, 'неопределённость второго сопротивления'),
      t2: finite(points[1].temperatureUncertainty ?? 0, 'неопределённость второй температуры')
    };
    if (Object.values(u).some(value => value < 0)) throw new RangeError('Неопределённости не могут быть отрицательными');
    const dT = t2 - t1;
    const derivatives = {
      r1: -(r1 + r2) / (r1 * r1 * dT),
      r2: 1 / (r1 * dT),
      t1: (r2 - r1) / (r1 * dT * dT),
      t2: -(r2 - r1) / (r1 * dT * dT)
    };
    const variance = Object.keys(derivatives).reduce((sum, key) =>
      sum + derivatives[key] * derivatives[key] * u[key] * u[key], 0);
    const standardUncertainty = Math.sqrt(Math.max(0, variance));
    const relativeUncertainty = alpha !== 0 ? standardUncertainty / Math.abs(alpha) : Infinity;
    return {
      ...result,
      uncertainty: {
        method: 'gum',
        standardUncertaintyPerCelsius: standardUncertainty,
        relativeStandardUncertainty: relativeUncertainty,
        expandedUncertaintyPerCelsius: 2 * standardUncertainty,
        expandedUncertaintyPpmPerCelsius: 2 * standardUncertainty * 1e6,
        coverageFactor: 2,
        inputUncertainties: u
      }
    };
  }

  function multiPointTcr(points, referenceTemperature, excludedIds = []) {
    if (!Array.isArray(points)) throw new TypeError('Точки измерений должны быть массивом');
    const excluded = new Set(excludedIds);
    const rows = points.map((point, index) => ({
      id: point.id ?? index,
      temperature: temperatureToCelsius(point.temperature, point.temperatureUnit || '°C'),
      resistance: resistanceToOhm(point.resistance, point.resistanceUnit || 'Ом'),
      excluded: Boolean(point.excluded) || excluded.has(point.id ?? index)
    }));
    const used = rows.filter(point => !point.excluded);
    if (used.length < 3) throw new RangeError('Для регрессии требуется не менее трёх включённых точек');
    if (used.some(point => point.resistance <= 0)) throw new RangeError('Сопротивление должно быть больше нуля');
    const uniqueTemperatures = new Set(used.map(point => point.temperature));
    if (uniqueTemperatures.size < 2) throw new RangeError('Температуры измерений должны различаться');

    const tref = temperatureToCelsius(referenceTemperature);
    const xs = used.map(point => point.temperature - tref);
    const ys = used.map(point => point.resistance);
    const xMean = xs.reduce((sum, value) => sum + value, 0) / xs.length;
    const yMean = ys.reduce((sum, value) => sum + value, 0) / ys.length;
    const sxx = xs.reduce((sum, value) => sum + (value - xMean) ** 2, 0);
    if (sxx === 0) throw new RangeError('Диапазон температур регрессии равен нулю');
    const slope = xs.reduce((sum, value, index) => sum + (value - xMean) * (ys[index] - yMean), 0) / sxx;
    const intercept = yMean - slope * xMean;
    if (!Number.isFinite(intercept) || intercept <= 0) throw new RangeError('Опорное сопротивление регрессии должно быть больше нуля');

    const residuals = used.map((point, index) => point.resistance - (intercept + slope * xs[index]));
    const ssRes = residuals.reduce((sum, residual) => sum + residual ** 2, 0);
    const ssTot = ys.reduce((sum, value) => sum + (value - yMean) ** 2, 0);
    const rSquared = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
    const residualVariance = used.length > 2 ? ssRes / (used.length - 2) : null;
    const slopeVariance = residualVariance === null ? null : residualVariance / sxx;
    const interceptVariance = residualVariance === null ? null : residualVariance * (1 / used.length + xMean ** 2 / sxx);
    const slopeInterceptCovariance = residualVariance === null ? null : -xMean * residualVariance / sxx;
    const alpha = slope / intercept;
    const coefficientUncertaintyPerCelsius = residualVariance === null ? null : Math.sqrt(Math.max(0,
      (slopeVariance / intercept ** 2) +
      (slope ** 2 * interceptVariance / intercept ** 4) -
      (2 * slope * slopeInterceptCovariance / intercept ** 3)
    ));
    const rmseOhm = Math.sqrt(ssRes / used.length);
    const qualityWarnings = [];
    const duplicateTemperatures = used.length - uniqueTemperatures.size;
    if (duplicateTemperatures > 0) qualityWarnings.push(`${duplicateTemperatures} повторных измерений температуры; проверьте стабильность.`);
    const outlierIds = used.filter((point, index) => rmseOhm > 0 && Math.abs(residuals[index]) > 3 * rmseOhm).map(point => point.id);
    if (outlierIds.length) qualityWarnings.push(`Возможные выбросы: ${outlierIds.join(', ')}. Точки автоматически не удалялись.`);
    if (used.length >= 4 && rSquared < 0.98) qualityWarnings.push('Низкий R² может указывать на нелинейность или нестабильность измерений; оцените материал и методику измерений.');
    return {
      alphaPerCelsius: alpha,
      coefficientPpmPerCelsius: alpha * 1e6,
      coefficientStandardUncertaintyPerCelsius: coefficientUncertaintyPerCelsius,
      coefficientStandardUncertaintyPpmPerCelsius: coefficientUncertaintyPerCelsius === null ? null : coefficientUncertaintyPerCelsius * 1e6,
      degreesOfFreedom: used.length - 2,
      referenceResistanceOhm: intercept,
      referenceTemperatureCelsius: tref,
      slopeOhmPerCelsius: slope,
      rSquared,
      rmseOhm,
      maxAbsoluteResidualOhm: Math.max(...residuals.map(Math.abs)),
      residuals: used.map((point, index) => ({ id: point.id, residualOhm: residuals[index] })),
      outlierIds,
      qualityWarnings,
      pointCount: used.length,
      excludedPointIds: rows.filter(point => point.excluded).map(point => point.id)
    };
  }

  function analyzeThermalSeries(points, thresholdTemperatureCelsius = null) {
    if (!Array.isArray(points) || points.length < 2) throw new RangeError('Требуется не менее двух измерений временного ряда');
    const rows = points.map((point, index) => ({
      id: point.id ?? index,
      timeSeconds: finite(point.timeSeconds, 'время измерения'),
      temperatureCelsius: point.temperature === '' || point.temperature === null || point.temperature === undefined
        ? null : temperatureToCelsius(point.temperature, point.temperatureUnit || '°C'),
      resistanceOhm: point.resistance === '' || point.resistance === null || point.resistance === undefined
        ? null : resistanceToOhm(point.resistance, point.resistanceUnit || 'Ом'),
      phase: String(point.phase || ''),
      pointName: String(point.pointName || ''),
      comment: String(point.comment || '')
    }));
    if (rows.some(point => point.timeSeconds < 0 || (point.temperatureCelsius === null && point.resistanceOhm === null))) {
      throw new RangeError('Время должно быть неотрицательным, и каждая строка должна содержать температуру или сопротивление');
    }
    if (rows.some((point, index) => index > 0 && point.timeSeconds <= rows[index - 1].timeSeconds)) {
      throw new RangeError('Метки времени измерений должны строго возрастать и не повторяться');
    }
    const withTemp = rows.filter(point => point.temperatureCelsius !== null);
    const withResistance = rows.filter(point => point.resistanceOhm !== null);
    const intervals = [];
    for (let index = 1; index < rows.length; index++) {
      const previous = rows[index - 1], current = rows[index];
      const dt = current.timeSeconds - previous.timeSeconds;
      intervals.push({
        fromId: previous.id,
        toId: current.id,
        timeSeconds: dt,
        temperatureRateCelsiusPerMinute: previous.temperatureCelsius === null || current.temperatureCelsius === null
          ? null : (current.temperatureCelsius - previous.temperatureCelsius) / dt * 60,
        resistanceChangeOhm: previous.resistanceOhm === null || current.resistanceOhm === null
          ? null : current.resistanceOhm - previous.resistanceOhm
      });
    }
    let timeToThresholdSeconds = null;
    if (thresholdTemperatureCelsius !== null && thresholdTemperatureCelsius !== '') {
      const threshold = temperatureToCelsius(thresholdTemperatureCelsius);
      for (let index = 1; index < withTemp.length; index++) {
        const previous = withTemp[index - 1], current = withTemp[index];
        if ((previous.temperatureCelsius - threshold) * (current.temperatureCelsius - threshold) <= 0 &&
            previous.temperatureCelsius !== current.temperatureCelsius) {
          const fraction = (threshold - previous.temperatureCelsius) / (current.temperatureCelsius - previous.temperatureCelsius);
          timeToThresholdSeconds = previous.timeSeconds + fraction * (current.timeSeconds - previous.timeSeconds);
          break;
        }
      }
    }
    return {
      pointCount: rows.length,
      startTimeSeconds: rows[0].timeSeconds,
      endTimeSeconds: rows[rows.length - 1].timeSeconds,
      initialTemperatureCelsius: withTemp.length ? withTemp[0].temperatureCelsius : null,
      maximumTemperatureCelsius: withTemp.length ? Math.max(...withTemp.map(point => point.temperatureCelsius)) : null,
      finalTemperatureCelsius: withTemp.length ? withTemp[withTemp.length - 1].temperatureCelsius : null,
      temperatureChangeCelsius: withTemp.length >= 2 ? withTemp[withTemp.length - 1].temperatureCelsius - withTemp[0].temperatureCelsius : null,
      initialResistanceOhm: withResistance.length ? withResistance[0].resistanceOhm : null,
      finalResistanceOhm: withResistance.length ? withResistance[withResistance.length - 1].resistanceOhm : null,
      resistanceChangeOhm: withResistance.length >= 2 ? withResistance[withResistance.length - 1].resistanceOhm - withResistance[0].resistanceOhm : null,
      timeToThresholdSeconds,
      intervals,
      measurements: rows
    };
  }

  function windingTemperature(input) {
    const coldOhm = resistanceToOhm(input.coldResistance, input.resistanceUnit || 'Ом');
    const hotOhm = resistanceToOhm(input.hotResistance, input.resistanceUnit || 'Ом');
    if (coldOhm <= 0 || hotOhm <= 0) throw new RangeError('Холодное и горячее сопротивления должны быть больше нуля');
    const coldC = temperatureToCelsius(input.coldTemperature, input.temperatureUnit || '°C');
    const k = finite(input.materialConstantCelsius, 'постоянная материала');
    if (k <= 0) throw new RangeError('Постоянная материала должна быть больше нуля');
    const hotC = hotOhm / coldOhm * (k + coldC) - k;
    if (!Number.isFinite(hotC) || hotC < -273.15) throw new RangeError('Рассчитанная температура обмотки некорректна');
    const result = { windingTemperatureCelsius: hotC, resistanceRatio: hotOhm / coldOhm, materialConstantCelsius: k };
    if (!input.uncertainty) return result;

    const options = input.uncertainty;
    const method = options.method || 'auto';
    const names = ['coldResistance', 'hotResistance', 'coldTemperature', 'materialConstant'];
    const values = [coldOhm, hotOhm, coldC, k];
    const uncertainties = [
      finite(options.uColdResistanceOhm ?? 0, 'неопределённость холодного сопротивления'),
      finite(options.uHotResistanceOhm ?? 0, 'неопределённость горячего сопротивления'),
      finite(options.uColdTemperatureCelsius ?? 0, 'неопределённость холодной температуры'),
      finite(options.uMaterialConstantCelsius ?? 0, 'неопределённость постоянной материала')
    ];
    if (uncertainties.some(value => value < 0)) throw new RangeError('Неопределённости не могут быть отрицательными');
    const covariancePairs = [
      ['coldResistance', 'hotResistance', 'coldResistanceHotResistance'],
      ['coldResistance', 'coldTemperature', 'coldResistanceColdTemperature'],
      ['coldResistance', 'materialConstant', 'coldResistanceMaterialConstant'],
      ['hotResistance', 'coldTemperature', 'hotResistanceColdTemperature'],
      ['hotResistance', 'materialConstant', 'hotResistanceMaterialConstant'],
      ['coldTemperature', 'materialConstant', 'coldTemperatureMaterialConstant']
    ];
    const covarianceMatrix = names.map((first, i) => names.map((second, j) => {
      if (i === j) return 1;
      const pair = covariancePairs.find(([a, b]) => (a === first && b === second) || (a === second && b === first));
      const covariance = pair ? options.covariances?.[pair[2]] : 0;
      if (covariance === undefined || covariance === null || covariance === '') return 0;
      const scale = uncertainties[i] * uncertainties[j];
      if (scale === 0) {
        if (Number(covariance) !== 0) throw new RangeError(`ковариация ${labelFor(first)}/${labelFor(second)} требует ненулевых неопределённостей`);
        return 0;
      }
      return finite(covariance, `ковариация ${labelFor(first)}/${labelFor(second)}`) / scale;
    }));
    let uncertaintyResult;
    if (method === 'gum') {
      const uncertaintyMap = Object.fromEntries(names.map((name, index) => [name, uncertainties[index]]));
      validateCovarianceMatrix(uncertaintyMap, options.covariances, covariancePairs);
      const derivatives = {
        coldResistance: -hotOhm * (k + coldC) / coldOhm ** 2,
        hotResistance: (k + coldC) / coldOhm,
        coldTemperature: hotOhm / coldOhm,
        materialConstant: hotOhm / coldOhm - 1
      };
      let variance = names.reduce((sum, name) => sum + derivatives[name] ** 2 * uncertaintyMap[name] ** 2, 0);
      const correlated = addCovarianceVariance(variance, derivatives, options.covariances, covariancePairs);
      variance = correlated.variance;
      if (variance < -1e-12) throw new RangeError('Бюджет неопределённости дал отрицательную дисперсию');
      const standard = Math.sqrt(Math.max(0, variance));
      const coverageFactor = finite(options.coverageFactor ?? 2, 'коэффициент охвата');
      if (coverageFactor <= 0) throw new RangeError('Коэффициент охвата должен быть больше нуля');
      uncertaintyResult = {
        method: 'gum',
        standardUncertaintyCelsius: standard,
        expandedUncertaintyCelsius: coverageFactor * standard,
        coverageFactor,
        covarianceUsed: correlated.used
      };
    } else if (method === 'auto' || method === 'monte-carlo') {
      const sampled = monteCarloUncertainty({
        inputs: names.map((name, index) => ({
          name,
          value: values[index],
          uncertainty: uncertainties[index],
          distribution: options.distributions?.[name] || { type: 'normal' }
        })),
        correlations: covarianceMatrix,
        iterations: options.iterations,
        seed: options.seed,
        coverageProbability: options.coverageProbability,
        coverageFactor: options.coverageFactor,
        evaluate: sample => {
          if (sample.coldResistance <= 0 || sample.materialConstant <= 0) {
            throw new RangeError('Выборочные сопротивление и постоянная материала должны быть положительными');
          }
          const temperature = sample.hotResistance / sample.coldResistance *
            (sample.materialConstant + sample.coldTemperature) - sample.materialConstant;
          if (!Number.isFinite(temperature) || temperature < -273.15) {
            throw new RangeError('Выборочная температура обмотки физически недопустима');
          }
          return temperature;
        }
      });
      uncertaintyResult = {
        ...sampled,
        method: 'monte-carlo',
        standardUncertaintyCelsius: sampled.standardUncertainty,
        expandedUncertaintyCelsius: sampled.expandedUncertainty,
        covarianceUsed: covarianceMatrix.some((row, i) => row.some((value, j) => i !== j && value !== 0))
      };
    } else {
      throw new RangeError('Метод неопределённости должен быть auto, gum или monte-carlo');
    }
    return { ...result, uncertainty: uncertaintyResult };
  }

  function solveLinearSystem(matrix, vector) {
    const size = vector.length;
    const rows = matrix.map((row, index) => [...row, vector[index]]);
    for (let column = 0; column < size; column++) {
      let pivot = column;
      for (let row = column + 1; row < size; row++) {
        if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
      }
      if (Math.abs(rows[pivot][column]) < 1e-14) return null;
      [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
      const divisor = rows[column][column];
      for (let index = column; index <= size; index++) rows[column][index] /= divisor;
      for (let row = 0; row < size; row++) {
        if (row === column) continue;
        const factor = rows[row][column];
        for (let index = column; index <= size; index++) rows[row][index] -= factor * rows[column][index];
      }
    }
    return rows.map(row => row[size]);
  }

  const COOLING_QUALITY_BANDS = Object.freeze([
    { minimum: 0.98, quality: 'good', label: 'хорошее' },
    { minimum: 0.95, quality: 'acceptable', label: 'приемлемое' },
    { minimum: 0.90, quality: 'low', label: 'низкое/предварительное' },
    { minimum: -Infinity, quality: 'insufficient', label: 'неприемлемое для автоматического принятия' }
  ]);

  function coolingQualityBand(rSquared) {
    const value = finite(rSquared, 'R² аппроксимации охлаждения');
    return COOLING_QUALITY_BANDS.find(band => value >= band.minimum);
  }

  function coolingResidualDiagnostics(residuals, rmse) {
    const issues = [];
    const finiteResiduals = residuals.every(value => Number.isFinite(value));
    if (!finiteResiduals) issues.push('остатки содержат нечисловые значения');
    const standardized = residuals.map(value => rmse > 0 ? value / rmse : 0);
    const maxStandardized = standardized.length ? Math.max(...standardized.map(Math.abs)) : 0;
    if (rmse > 0 && maxStandardized > 5) {
      issues.push(`максимальный стандартизованный остаток ${maxStandardized.toFixed(2)} превышает 5`);
    }
    return {
      rmse,
      maxAbsoluteResidual: residuals.length ? Math.max(...residuals.map(Math.abs)) : 0,
      maxStandardizedResidual: maxStandardized,
      standardizedResiduals: standardized,
      criticalIssues: issues
    };
  }

  function coolingFitAcceptance(input) {
    const rSquared = finite(input.rSquared, 'R² аппроксимации охлаждения');
    const minimumR2 = finite(input.minimumR2 ?? 0.95, 'минимальный R² аппроксимации охлаждения');
    if (minimumR2 < 0.9 || minimumR2 > 1) {
      throw new RangeError('Минимальный R² аппроксимации охлаждения должен быть в диапазоне от 0,90 до 1');
    }
    const pointCount = Number(input.pointCount ?? 0);
    if (!Number.isInteger(pointCount) || pointCount < 0) {
      throw new RangeError('Число точек аппроксимации охлаждения должно быть неотрицательным целым');
    }
    const maxExtrapolationRatio = finite(input.maxExtrapolationRatio ?? 1, 'максимальное относительное расстояние экстраполяции');
    if (maxExtrapolationRatio < 0) throw new RangeError('Максимальное относительное расстояние экстраполяции не может быть отрицательным');
    const extrapolationDistanceRatio = finite(input.extrapolationDistanceRatio ?? 0, 'относительное расстояние экстраполяции');
    if (extrapolationDistanceRatio < 0) throw new RangeError('Относительное расстояние экстраполяции не может быть отрицательным');
    const physicalParameters = input.physicalParameters !== false;
    const uncertaintyEstimated = Boolean(input.uncertaintyEstimated);
    const criticalResidualIssues = Array.isArray(input.criticalResidualIssues)
      ? input.criticalResidualIssues.filter(Boolean)
      : [];
    const band = coolingQualityBand(rSquared);
    const refusalReasons = [];
    const qualityWarnings = [];
    if (rSquared < minimumR2) {
      refusalReasons.push(`R²=${rSquared.toFixed(5)} ниже заданного порога ${minimumR2.toFixed(3)}.`);
    }
    if (pointCount < 5) {
      refusalReasons.push(`Недостаточно измерений (${pointCount}); для автоматического принятия нужно не менее 5.`);
    }
    if (!physicalParameters) refusalReasons.push('Параметры модели физически недостоверны.');
    if (!uncertaintyEstimated) refusalReasons.push('Неопределённость экстраполяции не оценена.');
    if (criticalResidualIssues.length) {
      refusalReasons.push(`Критические остатки: ${criticalResidualIssues.join('; ')}.`);
    }
    if (extrapolationDistanceRatio > maxExtrapolationRatio) {
      refusalReasons.push(`Расстояние экстраполяции ${extrapolationDistanceRatio.toFixed(3)} превышает допустимое ${maxExtrapolationRatio.toFixed(3)}.`);
    }
    if (band.quality !== 'good') {
      qualityWarnings.push(`Качество аппроксимации: ${band.label}, R²=${rSquared.toFixed(5)}.`);
    }
    return {
      quality: band.quality,
      qualityLabel: band.label,
      minimumR2,
      maxExtrapolationRatio,
      extrapolationDistanceRatio,
      acceptedAutomatically: refusalReasons.length === 0,
      meetsConfiguredThreshold: rSquared >= minimumR2,
      refusalReasons,
      qualityWarnings,
      gates: {
        rSquared: rSquared >= minimumR2,
        pointCount: pointCount >= 5,
        physicalParameters,
        residualDiagnostics: criticalResidualIssues.length === 0,
        uncertaintyEstimated,
        extrapolationDistance: extrapolationDistanceRatio <= maxExtrapolationRatio
      }
    };
  }

  function coolingAcceptanceDetails(acceptedAutomatically, options) {
    options = options || {};
    const justification = String(options.acceptJustification ?? '').trim();
    const acceptedByUser = !acceptedAutomatically && Boolean(options.acceptLowQuality);
    return {
      acceptedByUser,
      acceptanceJustification: justification || null,
      acceptanceJustificationMissing: acceptedByUser && !justification
    };
  }

  function coolingUncertaintyBasisNote() {
    return 'Стандартная неопределённость R₀ оценена только по остаткам регрессии; неопределённости прибора, холодного сопротивления, температуры и тепловой модели не входят.';
  }

  function fitCoolingFreeAsymptote(rows, options) {
    options = options || {};
    if (rows.length < 5) throw new RangeError('Для аппроксимации со свободной асимптотой требуется не менее пяти измерений охлаждения');
    const minimumR2 = finite(options.minimumR2 ?? 0.95, 'минимальный R² аппроксимации охлаждения');
    if (minimumR2 < 0.9 || minimumR2 > 1) throw new RangeError('Минимальный R² аппроксимации охлаждения должен быть в диапазоне от 0,90 до 1');
    const minResistance = Math.min(...rows.map(point => point.resistanceOhm));
    const maxResistance = Math.max(...rows.map(point => point.resistanceOhm));
    const spanSeconds = rows[rows.length - 1].timeSeconds - rows[0].timeSeconds;
    const first = rows[0], last = rows[rows.length - 1];
    if (spanSeconds <= 0 || first.resistanceOhm <= last.resistanceOhm) {
      throw new RangeError('Измерения не показывают снижения сопротивления во времени');
    }
    const scaledTimes = rows.map(point => point.timeSeconds / spanSeconds);
    const evaluate = parameters => {
      const [asymptote, logAmplitude, logRate] = parameters;
      const amplitude = Math.exp(logAmplitude), rateScaled = Math.exp(logRate);
      const predictions = rows.map((point, index) => asymptote + amplitude * Math.exp(-rateScaled * scaledTimes[index]));
      const residuals = rows.map((point, index) => point.resistanceOhm - predictions[index]);
      return {
        sumSquares: residuals.reduce((sum, value) => sum + value * value, 0),
        predictions,
        residuals,
        jacobian: rows.map((point, index) => {
          const exponential = amplitude * Math.exp(-rateScaled * scaledTimes[index]);
          return [1, exponential, -scaledTimes[index] * exponential];
        })
      };
    };
    const profileAt = asymptote => {
      if (asymptote < 0 || asymptote >= minResistance) return null;
      const logValues = rows.map(point => Math.log(point.resistanceOhm - asymptote));
      const xMean = scaledTimes.reduce((sum, value) => sum + value, 0) / rows.length;
      const yMean = logValues.reduce((sum, value) => sum + value, 0) / rows.length;
      const sxx = scaledTimes.reduce((sum, value) => sum + (value - xMean) ** 2, 0);
      const slope = scaledTimes.reduce((sum, value, index) =>
        sum + (value - xMean) * (logValues[index] - yMean), 0) / sxx;
      if (slope >= 0) return null;
      const parameters = [asymptote, yMean - slope * xMean, Math.log(-slope)];
      return { parameters, ...evaluate(parameters) };
    };
    const upperBound = minResistance * (1 - 1e-12);
    const gridSize = 128;
    const grid = Array.from({ length: gridSize + 1 }, (_, index) =>
      profileAt(upperBound * index / gridSize)).filter(Boolean);
    if (!grid.length) throw new RangeError('Не удалось найти физически допустимые параметры аппроксимации охлаждения');
    let bestIndex = 0;
    for (let index = 1; index < grid.length; index++) {
      if (grid[index].sumSquares < grid[bestIndex].sumSquares) bestIndex = index;
    }
    let lowerBound = upperBound * Math.max(0, bestIndex - 1) / gridSize;
    let searchUpper = upperBound * Math.min(gridSize, bestIndex + 1) / gridSize;
    const goldenRatio = (Math.sqrt(5) - 1) / 2;
    let left = searchUpper - goldenRatio * (searchUpper - lowerBound);
    let right = lowerBound + goldenRatio * (searchUpper - lowerBound);
    let leftFit = profileAt(left), rightFit = profileAt(right);
    for (let iteration = 0; iteration < 160; iteration++) {
      if (leftFit && (!rightFit || leftFit.sumSquares <= rightFit.sumSquares)) {
        searchUpper = right;
        right = left;
        rightFit = leftFit;
        left = searchUpper - goldenRatio * (searchUpper - lowerBound);
        leftFit = profileAt(left);
      } else {
        lowerBound = left;
        left = right;
        leftFit = rightFit;
        right = lowerBound + goldenRatio * (searchUpper - lowerBound);
        rightFit = profileAt(right);
      }
    }
    const candidates = [grid[bestIndex], leftFit, rightFit].filter(Boolean).sort((a, b) => a.sumSquares - b.sumSquares);
    const best = candidates[0], [asymptote, logAmplitude, logRate] = best.parameters;
    const amplitude = Math.exp(logAmplitude), ratePerSecond = Math.exp(logRate) / spanSeconds;
    if (![asymptote, amplitude, ratePerSecond].every(Number.isFinite) ||
        asymptote < 0 || asymptote >= minResistance || amplitude <= 0 || ratePerSecond <= 0) {
      throw new RangeError('Аппроксимация охлаждения дала физически недопустимые параметры');
    }
    const mean = rows.reduce((sum, point) => sum + point.resistanceOhm, 0) / rows.length;
    const total = rows.reduce((sum, point) => sum + (point.resistanceOhm - mean) ** 2, 0);
    const rSquared = total === 0 ? 1 : 1 - best.sumSquares / total;
    const degreesOfFreedom = rows.length - 3;
    let parameterCovariance = null;
    if (degreesOfFreedom > 0) {
      const normal = Array.from({ length: 3 }, () => Array(3).fill(0));
      best.jacobian.forEach(row => row.forEach((value, i) =>
        row.forEach((other, j) => { normal[i][j] += value * other; })));
      const inverse = normal.map((_, column) => solveLinearSystem(normal, normal.map((__, index) => index === column ? 1 : 0)));
      if (inverse.every(Boolean)) {
        const residualVariance = best.sumSquares / degreesOfFreedom;
        parameterCovariance = normal.map((_, row) =>
          normal.map((__, column) => inverse[column][row] * residualVariance));
      }
    }
    const extrapolatedResistanceAtShutdownOhm = asymptote + amplitude;
    const extrapolationDistanceSeconds = Math.max(0, rows[0].timeSeconds);
    const extrapolationDistanceRatio = extrapolationDistanceSeconds / spanSeconds;
    const maxExtrapolationRatio = finite(options.maxExtrapolationRatio ?? 1, 'максимальное относительное расстояние экстраполяции');
    if (maxExtrapolationRatio < 0) throw new RangeError('Максимальное относительное расстояние экстраполяции не может быть отрицательным');
    let standardUncertaintyOhm = null;
    if (parameterCovariance) {
      const varianceAtShutdown = parameterCovariance[0][0] +
        amplitude ** 2 * parameterCovariance[1][1] +
        2 * amplitude * parameterCovariance[0][1];
      if (varianceAtShutdown >= 0) standardUncertaintyOhm = Math.sqrt(varianceAtShutdown);
    }
    const residualDiagnostics = coolingResidualDiagnostics(
      best.residuals,
      Math.sqrt(best.sumSquares / rows.length)
    );
    const acceptance = coolingFitAcceptance({
      rSquared,
      minimumR2,
      pointCount: rows.length,
      physicalParameters: [asymptote, amplitude, ratePerSecond].every(Number.isFinite) &&
        asymptote >= 0 && asymptote < minResistance && amplitude > 0 && ratePerSecond > 0,
      uncertaintyEstimated: standardUncertaintyOhm !== null && Number.isFinite(standardUncertaintyOhm),
      criticalResidualIssues: residualDiagnostics.criticalIssues,
      extrapolationDistanceRatio,
      maxExtrapolationRatio
    });
    const acceptedAutomatically = acceptance.acceptedAutomatically;
    const quality = acceptance.quality;
    const qualityWarnings = [...acceptance.qualityWarnings];
    const acceptanceDetails = coolingAcceptanceDetails(acceptedAutomatically, options);
    if (acceptanceDetails.acceptanceJustificationMissing) {
      qualityWarnings.push('Ручное принятие выполнено без указания обоснования.');
    }
    if (extrapolationDistanceRatio > maxExtrapolationRatio) {
      qualityWarnings.push('Экстраполяция до отключения превышает допустимое расстояние; автоматическое принятие запрещено.');
    }
    return {
      model: 'R(t) = R∞ + A × exp(-k × t)',
      modelType: 'free-asymptote',
      asymptoticResistanceOhm: asymptote,
      amplitudeOhm: amplitude,
      coolingRatePerSecond: ratePerSecond,
      estimatedResistanceAtShutdownOhm: extrapolatedResistanceAtShutdownOhm,
      extrapolatedResistanceAtShutdownOhm: acceptedAutomatically || options.acceptLowQuality
        ? extrapolatedResistanceAtShutdownOhm : null,
      extrapolationDistanceSeconds,
      extrapolationDistanceRatio,
      maxExtrapolationRatio,
      rSquared,
      minimumR2,
      quality,
      qualityLabel: acceptance.qualityLabel,
      meetsConfiguredThreshold: acceptance.meetsConfiguredThreshold,
      qualityWarnings,
      refusalReasons: acceptance.refusalReasons,
      acceptanceGates: acceptance.gates,
      acceptedAutomatically,
      acceptedByUser: acceptanceDetails.acceptedByUser,
      acceptanceJustification: acceptanceDetails.acceptanceJustification,
      acceptanceJustificationMissing: acceptanceDetails.acceptanceJustificationMissing,
      uncertaintyBasis: 'regression-residuals-only',
      uncertaintyBasisNote: coolingUncertaintyBasisNote(),
      rmseOhm: Math.sqrt(best.sumSquares / rows.length),
      residualDiagnostics,
      degreesOfFreedom,
      standardUncertaintyOhm,
      expandedUncertaintyOhm: standardUncertaintyOhm === null ? null : 2 * standardUncertaintyOhm,
      parameterUncertainty: parameterCovariance ? {
        asymptoteOhm: Math.sqrt(Math.max(0, parameterCovariance[0][0])),
        amplitudeOhm: amplitude * Math.sqrt(Math.max(0, parameterCovariance[1][1])),
        ratePerSecond: ratePerSecond * Math.sqrt(Math.max(0, parameterCovariance[2][2]))
      } : null,
      residuals: rows.map((point, index) => ({
        id: point.id,
        timeSeconds: point.timeSeconds,
        measuredResistanceOhm: point.resistanceOhm,
        fittedResistanceOhm: best.predictions[index],
        residualOhm: best.residuals[index]
      })),
      pointCount: rows.length,
      measuredPoints: rows
    };
  }

  function fitCoolingExponential(points, coldResistance, resistanceUnit = 'Ом', options = {}) {
    if (resistanceUnit && typeof resistanceUnit === 'object') {
      options = resistanceUnit;
      resistanceUnit = options.resistanceUnit || 'Ом';
    }
    options = options || {};
    if (options.model === 'free-asymptote') {
      if (!Array.isArray(points)) throw new TypeError('Измерения охлаждения должны быть массивом');
      const rows = points.map((point, index) => ({
        id: point.id ?? index,
        timeSeconds: finite(point.timeSeconds, 'время измерения'),
        resistanceOhm: resistanceToOhm(point.resistance, point.resistanceUnit || resistanceUnit)
      })).sort((a, b) => a.timeSeconds - b.timeSeconds);
      if (rows.some(point => point.timeSeconds < 0 || point.resistanceOhm <= 0) ||
          new Set(rows.map(point => point.timeSeconds)).size !== rows.length) {
        throw new RangeError('Время охлаждения должно быть неотрицательным и уникальным, а сопротивления — положительными');
      }
      return fitCoolingFreeAsymptote(rows, options);
    }
    if (!Array.isArray(points) || points.length < 4) {
      throw new RangeError('Для экспоненциальной аппроксимации требуется не менее четырёх измерений охлаждения');
    }
    const coldOhm = resistanceToOhm(coldResistance, resistanceUnit);
    const rows = points.map((point, index) => ({
      id: point.id ?? index,
      timeSeconds: finite(point.timeSeconds, 'время измерения'),
      resistanceOhm: resistanceToOhm(point.resistance, point.resistanceUnit || resistanceUnit)
    }));
    if (rows.some(point => point.timeSeconds < 0 || point.resistanceOhm <= coldOhm)) {
      throw new RangeError('Время охлаждения должно быть неотрицательным, а сопротивление — превышать холодное сопротивление');
    }
    if (new Set(rows.map(point => point.timeSeconds)).size !== rows.length) {
      throw new RangeError('Время измерений охлаждения не должно повторяться');
    }
    const xs = rows.map(point => point.timeSeconds);
    const ys = rows.map(point => Math.log(point.resistanceOhm - coldOhm));
    const xMean = xs.reduce((sum, value) => sum + value, 0) / xs.length;
    const yMean = ys.reduce((sum, value) => sum + value, 0) / ys.length;
    const sxx = xs.reduce((sum, value) => sum + (value - xMean) ** 2, 0);
    if (sxx === 0) throw new RangeError('Диапазон времени охлаждения равен нулю');
    const slope = xs.reduce((sum, value, index) => sum + (value - xMean) * (ys[index] - yMean), 0) / sxx;
    if (slope >= 0) throw new RangeError('Измерения не показывают экспоненциального охлаждения');
    const intercept = yMean - slope * xMean;
    const logResiduals = ys.map((value, index) => value - (intercept + slope * xs[index]));
    const ssRes = logResiduals.reduce((sum, value) => sum + value ** 2, 0);
    const ssTot = ys.reduce((sum, value) => sum + (value - yMean) ** 2, 0);
    const rSquaredLogResistance = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
    const amplitudeOhm = Math.exp(intercept);
    const ratePerSecond = -slope;
    const estimatedResistanceAtShutdownOhm = coldOhm + amplitudeOhm;
    const fittedResistanceOhm = xs.map(value => coldOhm + amplitudeOhm * Math.exp(-ratePerSecond * value));
    const resistanceResiduals = rows.map((point, index) => point.resistanceOhm - fittedResistanceOhm[index]);
    const resistanceMean = rows.reduce((sum, point) => sum + point.resistanceOhm, 0) / rows.length;
    const ssResResistance = resistanceResiduals.reduce((sum, value) => sum + value ** 2, 0);
    const ssTotResistance = rows.reduce((sum, point) => sum + (point.resistanceOhm - resistanceMean) ** 2, 0);
    const rSquared = ssTotResistance === 0 ? 1 : 1 - ssResResistance / ssTotResistance;
    const rmseResistanceOhm = Math.sqrt(ssResResistance / rows.length);
    const residualDiagnostics = coolingResidualDiagnostics(resistanceResiduals, rmseResistanceOhm);
    const degreesOfFreedom = rows.length - 2;
    let interceptVariance = null;
    let slopeVariance = null;
    if (degreesOfFreedom > 0) {
      const residualVariance = ssRes / degreesOfFreedom;
      interceptVariance = residualVariance * (1 / rows.length + xMean ** 2 / sxx);
      slopeVariance = residualVariance / sxx;
    }
    const standardUncertaintyOhm = interceptVariance === null || interceptVariance < 0
      ? null : amplitudeOhm * Math.sqrt(interceptVariance);
    const minTimeSeconds = Math.min(...xs);
    const maxTimeSeconds = Math.max(...xs);
    const spanSeconds = maxTimeSeconds - minTimeSeconds;
    const extrapolationDistanceSeconds = Math.max(0, minTimeSeconds);
    const extrapolationDistanceRatio = spanSeconds > 0 ? extrapolationDistanceSeconds / spanSeconds : 0;
    const minimumR2 = finite(options.minimumR2 ?? 0.95, 'минимальный R² аппроксимации охлаждения');
    if (minimumR2 < 0.9 || minimumR2 > 1) throw new RangeError('Минимальный R² аппроксимации охлаждения должен быть в диапазоне от 0,90 до 1');
    const maxExtrapolationRatio = finite(options.maxExtrapolationRatio ?? 1, 'максимальное относительное расстояние экстраполяции');
    if (maxExtrapolationRatio < 0) throw new RangeError('Максимальное относительное расстояние экстраполяции не может быть отрицательным');
    const acceptance = coolingFitAcceptance({
      rSquared,
      minimumR2,
      pointCount: rows.length,
      physicalParameters: coldOhm > 0 && amplitudeOhm > 0 && ratePerSecond > 0 &&
        coldOhm < Math.min(...rows.map(point => point.resistanceOhm)),
      uncertaintyEstimated: standardUncertaintyOhm !== null && Number.isFinite(standardUncertaintyOhm),
      criticalResidualIssues: residualDiagnostics.criticalIssues,
      extrapolationDistanceRatio,
      maxExtrapolationRatio
    });
    const acceptedAutomatically = acceptance.acceptedAutomatically;
    const qualityWarnings = [...acceptance.qualityWarnings];
    const acceptanceDetails = coolingAcceptanceDetails(acceptedAutomatically, options);
    if (acceptanceDetails.acceptanceJustificationMissing) {
      qualityWarnings.push('Ручное принятие выполнено без указания обоснования.');
    }
    if (extrapolationDistanceRatio > maxExtrapolationRatio) {
      qualityWarnings.push('Экстраполяция до отключения превышает допустимое расстояние; автоматическое принятие запрещено.');
    }
    return {
      model: 'R(t) = Rcold + A × exp(-k × t)',
      modelType: 'fixed-cold-resistance',
      coldResistanceOhm: coldOhm,
      amplitudeOhm,
      coolingRatePerSecond: ratePerSecond,
      estimatedResistanceAtShutdownOhm,
      extrapolatedResistanceAtShutdownOhm: estimatedResistanceAtShutdownOhm,
      extrapolationDistanceSeconds,
      extrapolationDistanceRatio,
      maxExtrapolationRatio,
      rSquared,
      rSquaredLogResistance,
      minimumR2,
      quality: acceptance.quality,
      qualityLabel: acceptance.qualityLabel,
      meetsConfiguredThreshold: acceptance.meetsConfiguredThreshold,
      qualityWarnings,
      refusalReasons: acceptance.refusalReasons,
      acceptanceGates: acceptance.gates,
      acceptedAutomatically,
      acceptedByUser: acceptanceDetails.acceptedByUser,
      acceptanceJustification: acceptanceDetails.acceptanceJustification,
      acceptanceJustificationMissing: acceptanceDetails.acceptanceJustificationMissing,
      uncertaintyBasis: 'regression-residuals-only',
      uncertaintyBasisNote: coolingUncertaintyBasisNote(),
      rmseLogResistance: Math.sqrt(ssRes / rows.length),
      rmseOhm: rmseResistanceOhm,
      residualDiagnostics,
      degreesOfFreedom,
      standardUncertaintyOhm,
      expandedUncertaintyOhm: standardUncertaintyOhm === null ? null : 2 * standardUncertaintyOhm,
      parameterUncertainty: interceptVariance === null ? null : {
        amplitudeOhm: amplitudeOhm * Math.sqrt(Math.max(0, interceptVariance)),
        ratePerSecond: Math.sqrt(Math.max(0, slopeVariance))
      },
      residuals: rows.map((point, index) => ({
        id: point.id,
        timeSeconds: point.timeSeconds,
        measuredResistanceOhm: point.resistanceOhm,
        fittedResistanceOhm: fittedResistanceOhm[index],
        residualOhm: resistanceResiduals[index]
      })),
      pointCount: rows.length,
      measuredPoints: rows
    };
  }

  const api = Object.freeze({
    resistanceToOhm,
    ohmToResistance,
    temperatureToCelsius,
    coefficientPerCelsius,
    linearResistanceCorrection,
    monteCarloUncertainty,
    materialModelEvaluation,
    materialRangeAssessment,
    tableUncertaintySummary,
    correctionUncertainty,
    twoPointTcr,
    multiPointTcr,
    windingTemperature,
    fitCoolingExponential,
    coolingFitAcceptance,
    coolingQualityBand,
    analyzeThermalSeries
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EATemperatureResistance = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
