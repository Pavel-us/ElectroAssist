const assert = require('node:assert/strict');
const store = new Map();
global.localStorage = { getItem: key => (store.has(key) ? store.get(key) : null), setItem: (key, value) => store.set(key, String(value)), removeItem: key => store.delete(key) };
global.window = global;
const temperature = require('../src/temperature-resistance.js');
require('../src/normative-extra-data.js');
const core = require('../src/core2.js');

const close = (actual, expected, tolerance = 1e-10) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

close(temperature.resistanceToOhm(100, 'мОм'), 0.1);
close(temperature.ohmToResistance(0.1, 'мкОм'), 100000);
close(temperature.temperatureToCelsius(293.15, 'K'), 20);
close(temperature.coefficientPerCelsius(3930, 'ppm/°C'), 0.00393);
assert.throws(() => temperature.temperatureToCelsius(-1, 'K'), /не может быть отрицательн/);
assert.throws(() => temperature.resistanceToOhm(1, 'V'), /Неподдерживаемая единица сопротивления/);

const correction = temperature.linearResistanceCorrection({
  resistance: 100,
  resistanceUnit: 'мОм',
  measuredTemperature: 50,
  measuredTemperatureUnit: '°C',
  referenceTemperature: 20,
  referenceTemperatureUnit: '°C',
  coefficient: 3930,
  coefficientUnit: 'ppm/°C'
});
close(correction.resultOhm, 100 / 1.1179 / 1000, 1e-12);
close(correction.relativeChangePercent, (1 / 1.1179 - 1) * 100, 1e-10);

const forward = temperature.linearResistanceCorrection({
  resistance: 100,
  resistanceUnit: 'мОм',
  measuredTemperature: 50,
  measuredTemperatureUnit: '°C',
  referenceTemperature: 20,
  referenceTemperatureUnit: '°C',
  coefficient: 0.00393,
  coefficientUnit: '1/°C'
});
const reverse = temperature.linearResistanceCorrection({
  resistance: forward.resultOhm,
  resistanceUnit: 'Ом',
  measuredTemperature: 50,
  measuredTemperatureUnit: '°C',
  referenceTemperature: 20,
  referenceTemperatureUnit: '°C',
  coefficient: 3930,
  coefficientUnit: 'ppm/°C',
  direction: 'reference_to_measured'
});
close(reverse.resultOhm, 0.1);
const anchoredLinear = temperature.linearResistanceCorrection({
  resistance: 100, resistanceUnit: 'Ом', measuredTemperature: 50, measuredTemperatureUnit: '°C',
  referenceTemperature: 30, referenceTemperatureUnit: '°C',
  model: { type: 'linear', alpha: 3930, coefficientUnit: 'ppm/°C', referenceTemperature: 20, minTemperatureC: 0, maxTemperatureC: 100 }
});
close(anchoredLinear.resultOhm, 100 * (1 + 0.00393 * 10) / (1 + 0.00393 * 30));
assert.equal(anchoredLinear.materialRangeStatus, 'within-confirmed-range');
const outsideLinear = temperature.linearResistanceCorrection({
  resistance: 100, resistanceUnit: 'Ом', measuredTemperature: 120, measuredTemperatureUnit: '°C',
  referenceTemperature: 30, referenceTemperatureUnit: '°C',
  model: { type: 'linear', alpha: 3930, coefficientUnit: 'ppm/°C', referenceTemperature: 20, minTemperatureC: 0, maxTemperatureC: 100 }
});
assert.equal(outsideLinear.materialRangeStatus, 'outside-confirmed-range');
assert.ok(outsideLinear.materialRangeWarnings.some(message => /вне подтверждённого диапазона/.test(message)));
assert.ok(Number.isFinite(outsideLinear.resultOhm));
const outsideBelowLinear = temperature.linearResistanceCorrection({
  resistance: 100, resistanceUnit: 'Ом', measuredTemperature: -10, measuredTemperatureUnit: '°C',
  referenceTemperature: 30, referenceTemperatureUnit: '°C',
  model: { type: 'linear', alpha: 3930, coefficientUnit: 'ppm/°C', referenceTemperature: 20, minTemperatureC: 0, maxTemperatureC: 100 }
});
assert.equal(outsideBelowLinear.materialRangeStatus, 'outside-confirmed-range');
assert.ok(outsideBelowLinear.materialRangeWarnings.some(message => /экстраполяц/.test(message)));
const unverifiedLinear = temperature.linearResistanceCorrection({
  resistance: 100, resistanceUnit: 'Ом', measuredTemperature: 50, measuredTemperatureUnit: '°C',
  referenceTemperature: 30, referenceTemperatureUnit: '°C',
  coefficient: 3930, coefficientUnit: 'ppm/°C'
});
assert.equal(unverifiedLinear.materialRangeStatus, 'unverified');
assert.ok(unverifiedLinear.materialRangeWarnings.some(message => /не подтверждён/.test(message)));
const polynomial = temperature.linearResistanceCorrection({
  resistance: 10, resistanceUnit: 'Ом', measuredTemperature: 40, measuredTemperatureUnit: '°C',
  referenceTemperature: 20, referenceTemperatureUnit: '°C',
  model: { type: 'polynomial', alpha: 0.01, coefficientUnit: '1/°C', beta: 0.0001, gamma: 0, referenceTemperature: 20 }
});
close(polynomial.resultOhm, 10 / 1.24);
assert.equal(polynomial.modelType, 'polynomial');
const polynomialUncertainty = temperature.linearResistanceCorrection({
  resistance: 10, resistanceUnit: 'Ом', measuredTemperature: 40, measuredTemperatureUnit: '°C',
  referenceTemperature: 20, referenceTemperatureUnit: '°C',
  model: { type: 'polynomial', alpha: 0.01, coefficientUnit: '1/°C', beta: 0.0001, gamma: 0, referenceTemperature: 20 },
  uncertainty: { uResistanceOhm: 0.01, uMeasuredCelsius: 0.1, uReferenceCelsius: 0.1, uAlphaPerCelsius: 0.0001, uBeta: 0.00001, covariances: { measuredTemperatureAlpha: 0.000001 } }
});
assert.ok(Number.isFinite(polynomialUncertainty.standardUncertaintyOhm));
assert.equal(polynomialUncertainty.covarianceUsed, true);
const tabular = temperature.linearResistanceCorrection({
  resistance: 10, resistanceUnit: 'Ом', measuredTemperature: 40, measuredTemperatureUnit: '°C',
  referenceTemperature: 20, referenceTemperatureUnit: '°C',
  model: { type: 'table', referenceTemperature: 20, points: [
    { temperature: 0, resistanceRatio: 0.8 }, { temperature: 20, resistanceRatio: 1 },
    { temperature: 60, resistanceRatio: 1.4 }
  ] }
});
close(tabular.resultOhm, 10 / 1.2);
assert.equal(tabular.coefficientPpmPerCelsius, null);
assert.equal(tabular.materialRangeStatus, 'bounded-by-table');
assert.equal(tabular.materialTableAssumption, 'exact-values');
const extrapolatedTable = temperature.linearResistanceCorrection({
  resistance: 10, resistanceUnit: 'Ом', measuredTemperature: 80, measuredTemperatureUnit: '°C',
  referenceTemperature: 20, referenceTemperatureUnit: '°C',
  model: { type: 'table', referenceTemperature: 20, points: [
    { temperature: 0, resistanceRatio: 0.8 }, { temperature: 20, resistanceRatio: 1 },
    { temperature: 60, resistanceRatio: 1.4 }
  ] }
});
close(extrapolatedTable.resultOhm, 10 / 1.6);
assert.equal(extrapolatedTable.materialRangeStatus, 'outside-confirmed-range');
assert.ok(extrapolatedTable.materialRangeWarnings.some(message => /экстраполяц/.test(message)));
const tabularUncertainty = temperature.linearResistanceCorrection({
  resistance: 10, resistanceUnit: 'Ом', measuredTemperature: 40, measuredTemperatureUnit: '°C',
  referenceTemperature: 20, referenceTemperatureUnit: '°C',
  model: { type: 'table', referenceTemperature: 20, points: [
    { temperature: 0, resistanceRatio: 0.8 }, { temperature: 20, resistanceRatio: 1 },
    { temperature: 60, resistanceRatio: 1.4 }
  ] },
  uncertainty: { method: 'auto', iterations: 10000, seed: 11, uResistanceOhm: 0.1 }
});
assert.equal(tabularUncertainty.uncertaintyMethod, 'monte-carlo');
assert.equal(tabularUncertainty.uncertainty.iterations, 10000);
assert.equal(tabularUncertainty.uncertainty.seed, 11);
assert.ok(Number.isFinite(tabularUncertainty.expandedUncertaintyOhm));
const tabularDeclaredUncertainty = temperature.linearResistanceCorrection({
  resistance: 10, resistanceUnit: 'Ом', measuredTemperature: 40, measuredTemperatureUnit: '°C',
  referenceTemperature: 20, referenceTemperatureUnit: '°C',
  model: { type: 'table', referenceTemperature: 20, points: [
    { temperature: 0, resistanceRatio: 0.8, resistanceRatioUncertainty: 0.01 },
    { temperature: 20, resistanceRatio: 1, resistanceRatioUncertainty: 0.01 },
    { temperature: 60, resistanceRatio: 1.4, resistanceRatioUncertainty: 0.01 }
  ] },
  uncertainty: { method: 'monte-carlo', iterations: 10000, seed: 5 }
});
assert.equal(tabularDeclaredUncertainty.materialTableAssumption, 'declared-point-uncertainties');
assert.equal(tabularDeclaredUncertainty.materialTableUncertainty.pointsWithRatioUncertainty, 3);
assert.equal(tabularDeclaredUncertainty.uncertainty.tablePointUncertaintiesUsed, 3);
assert.ok(tabularDeclaredUncertainty.expandedUncertaintyOhm > 0);
assert.throws(() => temperature.tableUncertaintySummary({ type: 'table', points: [
  { temperature: 0, resistanceRatio: 1, resistanceRatioUncertainty: -0.1 },
  { temperature: 20, resistanceRatio: 1 }
] }), /не может быть отрицательн/);
assert.throws(() => temperature.linearResistanceCorrection({
  resistance: 1, resistanceUnit: 'Ом', measuredTemperature: 0, measuredTemperatureUnit: '°C',
  referenceTemperature: 100, referenceTemperatureUnit: '°C', coefficient: 20000, coefficientUnit: 'ppm/°C'
}), /Знаменатель/);

const uncertainty = temperature.correctionUncertainty({
  resistanceOhm: 0.1, measuredC: 50, referenceC: 20, alpha: 0.00393,
  direction: 'to_reference', uResistanceOhm: 0.001
});
close(uncertainty.standardUncertaintyOhm, 0.001 / 1.1179);
close(uncertainty.expandedUncertaintyOhm, 2 * uncertainty.standardUncertaintyOhm);
const independentUncertainty = temperature.correctionUncertainty({
  resistanceOhm: 1, measuredC: 30, referenceC: 20, alpha: 0.01,
  direction: 'to_reference', uResistanceOhm: 0.1, uAlphaPerCelsius: 0.001
});
const correlatedUncertainty = temperature.correctionUncertainty({
  resistanceOhm: 1, measuredC: 30, referenceC: 20, alpha: 0.01,
  direction: 'to_reference', uResistanceOhm: 0.1, uAlphaPerCelsius: 0.001,
  covariances: { resistanceAlpha: 0.00005 }
});
assert.ok(correlatedUncertainty.standardUncertaintyOhm < independentUncertainty.standardUncertaintyOhm);
assert.equal(correlatedUncertainty.covarianceUsed, true);
assert.ok(correlatedUncertainty.expandedUncertaintyOhm > correlatedUncertainty.standardUncertaintyOhm);
assert.throws(() => temperature.correctionUncertainty({
  resistanceOhm: 1, measuredC: 30, referenceC: 20, alpha: 0.01,
  direction: 'to_reference', uResistanceOhm: 0.1, uAlphaPerCelsius: 0.001,
  covariances: { resistanceAlpha: 0.0002 }
}), /превышает произведение/);
assert.throws(() => temperature.correctionUncertainty({
  resistanceOhm: 1, measuredC: 30, referenceC: 20, alpha: 0.01,
  direction: 'to_reference', uResistanceOhm: 0.1, uMeasuredCelsius: 0.1, uReferenceCelsius: 0.1,
  covariances: {
    resistanceMeasuredTemperature: 0.009,
    resistanceReferenceTemperature: 0.009,
    measuredReferenceTemperature: -0.009
  }
}), /положительно полуопределённой/);

const mcOptions = {
  inputs: [{ name: 'x', value: 10, uncertainty: 0.2 }, { name: 'y', value: 2, uncertainty: 0.1 }],
  correlations: [[1, 0.5], [0.5, 1]],
  iterations: 10000, seed: 42, evaluate: ({ x, y }) => x / y
};
const monteCarloA = temperature.monteCarloUncertainty(mcOptions);
const monteCarloB = temperature.monteCarloUncertainty(mcOptions);
assert.deepEqual(monteCarloA, monteCarloB, 'Monte Carlo results must be reproducible with an identical seed');
assert.equal(monteCarloA.iterations, 10000);
assert.equal(monteCarloA.rejectedSamples, 0);
assert.ok(monteCarloA.coverageInterval.lower < monteCarloA.estimate);
assert.ok(monteCarloA.coverageInterval.upper > monteCarloA.estimate);
assert.ok(Number.isFinite(monteCarloA.standardUncertainty));
assert.equal(temperature.monteCarloUncertainty({
  inputs: [{ name: 'x', value: 0, uncertainty: 1, distribution: { type: 'uniform' } }],
  iterations: 10000, seed: 7, evaluate: ({ x }) => x
}).rejectedSamples, 0);
assert.throws(() => temperature.monteCarloUncertainty({
  inputs: [{ name: 'x', value: 0, uncertainty: 1, distribution: { type: 'unknown' } }],
  iterations: 10000, seed: 7, evaluate: ({ x }) => x
}), /Неподдерживаемое распределение входных данных/);
assert.throws(() => temperature.monteCarloUncertainty({ ...mcOptions, iterations: 9999 }), /от 10000 до 1000000/);
assert.throws(() => temperature.monteCarloUncertainty({
  ...mcOptions, correlations: [[1, 0.9], [0.9, 1], [0, 0]]
}), /Размерность/);
assert.equal(monteCarloA.correlationMethod, 'gaussian-copula');
assert.deepEqual(monteCarloA.targetCorrelations, mcOptions.correlations);
assert.ok(Math.abs(monteCarloA.actualCorrelations[0][1] - 0.5) < 0.05);
assert.deepEqual(monteCarloA.correlationWarnings, []);
assert.equal(monteCarloA.convergenceCheck.coverageIntervalTolerance, 0.05);

const customInput = values => ({
  inputs: [{ name: 'x', value: 0, uncertainty: 1, distribution: { type: 'custom', values } }],
  iterations: 10000, seed: 9, evaluate: ({ x }) => x
});
const customMc = temperature.monteCarloUncertainty(customInput([
  { value: -1, probability: 0.5 }, { value: 1, probability: 0.5 }
]));
assert.equal(customMc.distributions[0].representation, 'standardized-offset');
assert.equal(customMc.distributions[0].weightSum, 1);
assert.ok(Math.abs(customMc.distributions[0].weightedMean) < 1e-12);
assert.ok(Math.abs(customMc.distributions[0].weightedVariance - 1) < 1e-12);
const physicalMc = temperature.monteCarloUncertainty({
  inputs: [{ name: 'x', value: 100, uncertainty: 1, distribution: {
    type: 'custom', mode: 'physical',
    values: [{ value: 10, weight: 0.5 }, { value: 20, weight: 0.5 }],
    minimum: 0, maximum: 50
  } }],
  iterations: 10000, seed: 1, evaluate: ({ x }) => x
});
assert.equal(physicalMc.distributions[0].representation, 'physical');
assert.ok(physicalMc.estimate >= 10 && physicalMc.estimate <= 20);
assert.throws(() => temperature.monteCarloUncertainty(customInput([])), /непустого/);
assert.throws(() => temperature.monteCarloUncertainty(customInput([
  { value: -1, weight: 0.5 }, { value: 1, weight: 0.4 }
])), /в сумме давать 1/);
assert.throws(() => temperature.monteCarloUncertainty(customInput([
  { value: 1, weight: 0.5 }, { value: 2, weight: 0.5 }
])), /средневзвешенное значение 0/);
assert.throws(() => temperature.monteCarloUncertainty(customInput([
  { value: -2, weight: 0.5 }, { value: 2, weight: 0.5 }
])), /средневзвешенную дисперсию 1/);
assert.throws(() => temperature.monteCarloUncertainty(customInput([
  { value: -1, weight: 0.5 }, { value: 1, weight: -0.5 }, { value: 1, weight: 1 }
])), /отрицательн/);
assert.throws(() => temperature.monteCarloUncertainty(customInput([
  { value: NaN, weight: 0.5 }, { value: 1, weight: 0.5 }
])), /конечным/);
assert.throws(() => temperature.monteCarloUncertainty({
  inputs: [{ name: 'x', value: 0, uncertainty: 1, distribution: {
    type: 'custom', values: [{ value: -1, weight: 0.5 }, { value: 1, weight: 0.5 }], minimum: 0.5
  } }],
  iterations: 10000, seed: 1, evaluate: ({ x }) => x
}), /нижнюю границу/);
const uniformCorrelated = temperature.monteCarloUncertainty({
  inputs: [
    { name: 'x', value: 0, uncertainty: 1, distribution: { type: 'uniform' } },
    { name: 'y', value: 0, uncertainty: 1, distribution: { type: 'uniform' } }
  ],
  correlations: [[1, 0.8], [0.8, 1]], iterations: 10000, seed: 3,
  evaluate: ({ x, y }) => x + y
});
assert.equal(uniformCorrelated.correlationMethod, 'gaussian-copula');
assert.ok(uniformCorrelated.correlationWarnings.some(message => /гауссова копула/.test(message)));
assert.ok(Number.isFinite(uniformCorrelated.actualCorrelations[0][1]));

const twoPoint = temperature.twoPointTcr([
  { resistance: 100, resistanceUnit: 'мОм', temperature: 20 },
  { resistance: 111.79, resistanceUnit: 'мОм', temperature: 50 }
]);
close(twoPoint.coefficientPpmPerCelsius, 3930);
assert.equal(twoPoint.statisticsAvailable, false);
assert.throws(() => temperature.twoPointTcr([
  { resistance: 1, temperature: 20 }, { resistance: 2, temperature: 20 }
]), /Температуры измерений должны различаться/);

const regressionPoints = [0, 20, 50, 80].map((t, i) => ({
  id: `p${i}`,
  temperature: t,
  resistance: 100 * (1 + 0.00393 * (t - 20))
}));
const regression = temperature.multiPointTcr(regressionPoints, 20, ['p3']);
close(regression.coefficientPpmPerCelsius, 3930, 1e-7);
close(regression.rSquared, 1, 1e-12);
assert.deepEqual(regression.excludedPointIds, ['p3']);
assert.equal(regression.residuals.length, 3);

const winding = temperature.windingTemperature({
  coldResistance: 100, hotResistance: 130, resistanceUnit: 'мОм',
  coldTemperature: 20, temperatureUnit: '°C', materialConstantCelsius: 234.5
});
close(winding.windingTemperatureCelsius, 96.35);
const windingGum = temperature.windingTemperature({
  coldResistance: 100, hotResistance: 130, resistanceUnit: 'мОм',
  coldTemperature: 20, temperatureUnit: '°C', materialConstantCelsius: 234.5,
  uncertainty: {
    method: 'gum', uColdResistanceOhm: 0.00001, uHotResistanceOhm: 0.00002,
    uColdTemperatureCelsius: 0.1, uMaterialConstantCelsius: 0.2, coverageFactor: 2
  }
});
assert.ok(windingGum.uncertainty.standardUncertaintyCelsius > 0);
close(windingGum.uncertainty.expandedUncertaintyCelsius, 2 * windingGum.uncertainty.standardUncertaintyCelsius);
const windingMcOptions = {
  coldResistance: 100, hotResistance: 130, resistanceUnit: 'мОм',
  coldTemperature: 20, temperatureUnit: '°C', materialConstantCelsius: 234.5,
  uncertainty: {
    method: 'auto', iterations: 10000, seed: 8,
    uColdResistanceOhm: 0.00001, uHotResistanceOhm: 0.00002
  }
};
assert.deepEqual(
  temperature.windingTemperature(windingMcOptions).uncertainty,
  temperature.windingTemperature(windingMcOptions).uncertainty
);
assert.equal(temperature.windingTemperature(windingMcOptions).uncertainty.method, 'monte-carlo');
assert.throws(() => temperature.windingTemperature({
  coldResistance: 100, hotResistance: 130, resistanceUnit: 'мОм',
  coldTemperature: 20, temperatureUnit: '°C', materialConstantCelsius: 234.5,
  uncertainty: {
    method: 'gum', uColdResistanceOhm: 0.00001, uHotResistanceOhm: 0.00001,
    covariances: { coldResistanceHotResistance: 0.000001 }
  }
}), /превышает произведение/);

const cooling = temperature.fitCoolingExponential(
  [1, 2, 3, 4].map(timeSeconds => ({
    timeSeconds,
    resistance: 10 + 20 * Math.exp(-0.2 * timeSeconds)
  })),
  10
);
close(cooling.extrapolatedResistanceAtShutdownOhm, 30, 1e-10);
close(cooling.coolingRatePerSecond, 0.2, 1e-10);
assert.equal(cooling.modelType, 'fixed-cold-resistance');
assert.equal(cooling.acceptedAutomatically, false);
assert.equal(cooling.acceptanceGates.pointCount, false);
assert.ok(cooling.refusalReasons.some(message => /Недостаточно измерений/.test(message)));
assert.ok(Number.isFinite(cooling.standardUncertaintyOhm));
assert.ok(Number.isFinite(cooling.rSquaredLogResistance));
assert.ok(Number.isFinite(cooling.rSquared));
const fixedCoolingPoints = Array.from({ length: 7 }, (_, index) => ({
  timeSeconds: 30 + index * 30,
  resistance: 10 + 20 * Math.exp(-0.02 * (30 + index * 30))
}));
const fixedCooling = temperature.fitCoolingExponential(fixedCoolingPoints, 10);
assert.equal(fixedCooling.modelType, 'fixed-cold-resistance');
assert.equal(fixedCooling.acceptedAutomatically, true);
assert.equal(fixedCooling.quality, 'good');
assert.ok(fixedCooling.standardUncertaintyOhm >= 0);
assert.equal(fixedCooling.uncertaintyBasis, 'regression-residuals-only');
assert.match(fixedCooling.uncertaintyBasisNote, /только по остаткам регрессии/);
close(fixedCooling.estimatedResistanceAtShutdownOhm, 30, 1e-6);
assert.equal(fixedCooling.extrapolatedResistanceAtShutdownOhm, fixedCooling.estimatedResistanceAtShutdownOhm);
const strictRatioFixed = temperature.fitCoolingExponential(fixedCoolingPoints, 10, 'Ом', {
  maxExtrapolationRatio: 0.1
});
assert.equal(strictRatioFixed.acceptanceGates.extrapolationDistance, false);
assert.equal(strictRatioFixed.acceptedAutomatically, false);
assert.ok(strictRatioFixed.refusalReasons.some(message => /Расстояние экстраполяции/.test(message)));
const relaxedRatioFixed = temperature.fitCoolingExponential(fixedCoolingPoints, 10, 'Ом', {
  maxExtrapolationRatio: 0.2
});
assert.equal(relaxedRatioFixed.acceptanceGates.extrapolationDistance, true);
assert.equal(relaxedRatioFixed.acceptedAutomatically, true);
assert.throws(() => temperature.fitCoolingExponential(fixedCoolingPoints, 10, 'Ом', {
  maxExtrapolationRatio: -0.1
}), /не может быть отрицательн/);
const lowQualityFixedPoints = [30, 20, 19, 18, 17, 16, 15]
  .map((resistance, index) => ({ timeSeconds: 10 + index * 10, resistance }));
const lowQualityFixed = temperature.fitCoolingExponential(lowQualityFixedPoints, 10);
assert.ok(lowQualityFixed.rSquared < 0.95);
assert.equal(lowQualityFixed.acceptedAutomatically, false);
assert.ok(lowQualityFixed.refusalReasons.some(message => /ниже заданного порога/.test(message)));
assert.notEqual(lowQualityFixed.quality, 'good');
const manuallyAcceptedFixed = temperature.fitCoolingExponential(lowQualityFixedPoints, 10, 'Ом', {
  acceptLowQuality: true
});
assert.equal(manuallyAcceptedFixed.acceptedByUser, true);
assert.equal(manuallyAcceptedFixed.acceptanceJustification, null);
assert.equal(manuallyAcceptedFixed.acceptanceJustificationMissing, true);
assert.ok(manuallyAcceptedFixed.qualityWarnings.some(message => /без указания обоснования/.test(message)));
assert.equal(manuallyAcceptedFixed.extrapolatedResistanceAtShutdownOhm,
  manuallyAcceptedFixed.estimatedResistanceAtShutdownOhm);
const justifiedFixed = temperature.fitCoolingExponential(lowQualityFixedPoints, 10, 'Ом', {
  acceptLowQuality: true,
  acceptJustification: 'Оператор подтвердил пригодность по паспорту испытания.'
});
assert.equal(justifiedFixed.acceptedByUser, true);
assert.equal(justifiedFixed.acceptanceJustification, 'Оператор подтвердил пригодность по паспорту испытания.');
assert.equal(justifiedFixed.acceptanceJustificationMissing, false);
assert.ok(!justifiedFixed.qualityWarnings.some(message => /без указания обоснования/.test(message)));
assert.throws(() => temperature.fitCoolingExponential(fixedCoolingPoints, 10, 'Ом', {
  minimumR2: 0.89
}), /от 0,90 до 1/);
assert.throws(() => temperature.fitCoolingExponential([
  { timeSeconds: 1, resistance: 11 },
  { timeSeconds: 2, resistance: 12 },
  { timeSeconds: 3, resistance: 13 }
], 10), /четырёх измерений охлаждения/);
const freeCoolingPoints = Array.from({ length: 8 }, (_, index) => ({
  timeSeconds: 60 + index * 60,
  resistance: 5 + 20 * Math.exp(-0.02 * (60 + index * 60))
}));
const freeCooling = temperature.fitCoolingExponential(freeCoolingPoints, null, 'Ом', {
  model: 'free-asymptote'
});
close(freeCooling.asymptoticResistanceOhm, 5, 1e-6);
close(freeCooling.amplitudeOhm, 20, 1e-6);
close(freeCooling.coolingRatePerSecond, 0.02, 1e-7);
close(freeCooling.estimatedResistanceAtShutdownOhm, 25, 1e-6);
assert.equal(freeCooling.modelType, 'free-asymptote');
assert.equal(freeCooling.acceptedAutomatically, true);
assert.equal(freeCooling.uncertaintyBasis, 'regression-residuals-only');
assert.ok(freeCooling.residuals.every(row => Number.isFinite(row.residualOhm)));
assert.ok(freeCooling.standardUncertaintyOhm >= 0);
assert.equal(freeCooling.extrapolationDistanceSeconds, 60);
const strictRatioFree = temperature.fitCoolingExponential(freeCoolingPoints, null, 'Ом', {
  model: 'free-asymptote', maxExtrapolationRatio: 0.1
});
assert.equal(strictRatioFree.acceptanceGates.extrapolationDistance, false);
assert.equal(strictRatioFree.acceptedAutomatically, false);
assert.equal(strictRatioFree.extrapolatedResistanceAtShutdownOhm, null);
const relaxedRatioFree = temperature.fitCoolingExponential(freeCoolingPoints, null, 'Ом', {
  model: 'free-asymptote', maxExtrapolationRatio: 0.2
});
assert.equal(relaxedRatioFree.acceptanceGates.extrapolationDistance, true);
assert.equal(relaxedRatioFree.acceptedAutomatically, true);
assert.throws(() => temperature.fitCoolingExponential(freeCoolingPoints.slice(0, 4), null, 'Ом', {
  model: 'free-asymptote'
}), /пяти измерений охлаждения/);
assert.throws(() => temperature.fitCoolingExponential(freeCoolingPoints, null, 'Ом', {
  model: 'free-asymptote', minimumR2: 0.89
}), /от 0,90 до 1/);
const lowQualityCoolingPoints = [10, 9.9, 9.8, 9.7, 9.6, 1]
  .map((resistance, index) => ({ timeSeconds: 10 + index * 10, resistance }));
const lowQualityCooling = temperature.fitCoolingExponential(lowQualityCoolingPoints, null, 'Ом', {
  model: 'free-asymptote'
});
assert.ok(lowQualityCooling.rSquared < 0.9);
assert.equal(lowQualityCooling.acceptedAutomatically, false);
assert.equal(lowQualityCooling.extrapolatedResistanceAtShutdownOhm, null);
const manuallyAcceptedCooling = temperature.fitCoolingExponential(lowQualityCoolingPoints, null, 'Ом', {
  model: 'free-asymptote', acceptLowQuality: true
});
assert.equal(manuallyAcceptedCooling.acceptedByUser, true);
assert.equal(manuallyAcceptedCooling.extrapolatedResistanceAtShutdownOhm,
  manuallyAcceptedCooling.estimatedResistanceAtShutdownOhm);
assert.equal(temperature.coolingQualityBand(0.985).quality, 'good');
assert.equal(temperature.coolingQualityBand(0.96).quality, 'acceptable');
assert.equal(temperature.coolingQualityBand(0.93).quality, 'low');
assert.equal(temperature.coolingQualityBand(0.89).quality, 'insufficient');
const thresholdRefusal = temperature.coolingFitAcceptance({
  rSquared: 0.93, minimumR2: 0.95, pointCount: 8, physicalParameters: true,
  uncertaintyEstimated: true, criticalResidualIssues: [], extrapolationDistanceRatio: 0.2
});
assert.equal(thresholdRefusal.acceptedAutomatically, false);
assert.equal(thresholdRefusal.meetsConfiguredThreshold, false);
assert.equal(thresholdRefusal.quality, 'low');
assert.equal(thresholdRefusal.qualityLabel, 'низкое/предварительное');
assert.ok(thresholdRefusal.refusalReasons.some(message => /ниже заданного порога/.test(message)));
assert.equal(thresholdRefusal.gates.rSquared, false);
const acceptedCooling = temperature.coolingFitAcceptance({
  rSquared: 0.99, minimumR2: 0.95, pointCount: 8, physicalParameters: true,
  uncertaintyEstimated: true, criticalResidualIssues: [], extrapolationDistanceRatio: 0.2
});
assert.equal(acceptedCooling.acceptedAutomatically, true);
assert.equal(acceptedCooling.quality, 'good');
assert.deepEqual(acceptedCooling.refusalReasons, []);
assert.equal(temperature.coolingFitAcceptance({
  rSquared: 0.99, minimumR2: 0.95, pointCount: 4, physicalParameters: true,
  uncertaintyEstimated: true, criticalResidualIssues: [], extrapolationDistanceRatio: 0.2
}).acceptedAutomatically, false);
assert.equal(temperature.coolingFitAcceptance({
  rSquared: 0.99, minimumR2: 0.95, pointCount: 8, physicalParameters: false,
  uncertaintyEstimated: true, criticalResidualIssues: [], extrapolationDistanceRatio: 0.2
}).acceptedAutomatically, false);
assert.equal(temperature.coolingFitAcceptance({
  rSquared: 0.99, minimumR2: 0.95, pointCount: 8, physicalParameters: true,
  uncertaintyEstimated: false, criticalResidualIssues: [], extrapolationDistanceRatio: 0.2
}).acceptedAutomatically, false);
assert.equal(temperature.coolingFitAcceptance({
  rSquared: 0.99, minimumR2: 0.95, pointCount: 8, physicalParameters: true,
  uncertaintyEstimated: true, criticalResidualIssues: ['выброс'], extrapolationDistanceRatio: 0.2
}).acceptedAutomatically, false);
assert.equal(temperature.coolingFitAcceptance({
  rSquared: 0.99, minimumR2: 0.95, pointCount: 8, physicalParameters: true,
  uncertaintyEstimated: true, criticalResidualIssues: [], extrapolationDistanceRatio: 1.2
}).acceptedAutomatically, false);
assert.ok(lowQualityCooling.refusalReasons.length > 0);
assert.equal(lowQualityCooling.quality, 'insufficient');
assert.ok(lowQualityCooling.residualDiagnostics);
assert.ok(Number.isFinite(lowQualityCooling.residualDiagnostics.maxAbsoluteResidual));
const thermalSeries = temperature.analyzeThermalSeries([
  { id: 'm1', timeSeconds: 10, temperature: 20, resistance: 0.1 },
  { id: 'm2', timeSeconds: 40, temperature: 50, resistance: 0.12 }
], 35);
close(thermalSeries.intervals[0].temperatureRateCelsiusPerMinute, 60);
close(thermalSeries.timeToThresholdSeconds, 25);
assert.throws(() => temperature.analyzeThermalSeries([
  { timeSeconds: 40, temperature: 50 },
  { timeSeconds: 10, temperature: 20 }
]), /строго возрастать/);

const newToolIds = [
  'resistance_temperature_correction',
  'resistance_tcr_two_point',
  'winding_temperature_resistance'
];
for (const id of newToolIds) assert.ok(core.T.some(tool => tool.id === id), `Missing registered tool ${id}`);
const correctionTool = core.T.find(tool => tool.id === 'resistance_temperature_correction');
const injectedSource = correctionTool.fn(core.vals(correctionTool, {
  R: 0.1, T: 50, Tref: 20, tcr: 3930, material: 'Test', source: '<img src=x onerror=alert(1)>'
})).find(row => row[0] === 'Источник коэффициента')[1];
assert.ok(injectedSource.includes('&lt;img'), 'user-supplied source text must be escaped before HTML rendering');
const tcrTool = core.T.find(tool => tool.id === 'resistance_tcr_two_point');
const tcrDefaults = tcrTool.fn(core.vals(tcrTool));
assert.ok(!tcrDefaults.some(row => row[3] === 'bad'), 'TCR calculation must succeed with optional metadata left at defaults');
const tcrWithoutMetadata = tcrTool.fn(core.vals(tcrTool, { R1: 100, T1: 20, R2: 104, T2: 30, material: '', source: '' }));
assert.ok(!tcrWithoutMetadata.some(row => row[3] === 'bad'), 'TCR calculation must not require optional metadata');
assert.ok(tcrWithoutMetadata.some(row => row[0] === 'Материал образца' && row[3] === 'warn'));
assert.ok(tcrWithoutMetadata.some(row => row[0] === 'Условия и методика' && row[3] === 'warn'));
const tcrWithoutMetadataFields = tcrTool.fn({ R1: 100, T1: 20, R2: 104, T2: 30 });
assert.ok(!tcrWithoutMetadataFields.some(row => row[3] === 'bad'), 'TCR calculation must also accept omitted metadata fields');
const windingTool = core.T.find(tool => tool.id === 'winding_temperature_resistance');
const windingWithoutMetadata = windingTool.fn(core.vals(windingTool, { R1: 100, R2: 130, T1: 20, K: 235, material: '', source: '' }));
assert.ok(!windingWithoutMetadata.some(row => row[3] === 'bad'), 'Winding temperature calculation must not require optional metadata');
assert.ok(windingWithoutMetadata.some(row => row[0] === 'Источник константы K' && row[3] === 'warn'));
const windingWithoutMetadataFields = windingTool.fn({ R1: 100, R2: 130, T1: 20, K: 235 });
assert.ok(!windingWithoutMetadataFields.some(row => row[3] === 'bad'), 'Winding temperature calculation must also accept omitted metadata fields');
const windingTextSource = windingTool.fn(core.vals(windingTool, {
  R1: 100, R2: 130, T1: 20, K: 235, material: 'copper',
  source: 'Типовое справочное значение K=235 °C; требуется сверка с принятой методикой и маркой проводника.'
}));
assert.ok(!windingTextSource.some(row => row[0] === 'Ошибка ввода'), 'winding metadata source accepts free text');
assert.ok(Number.isFinite(windingTextSource.find(row => row[0] === 'Оценка средней температуры обмотки')[1]), 'winding result is calculated with a text source');
const windingLibraryMaterial = windingTool.fn(core.vals(windingTool, { R1: 100, R2: 130, T1: 20, K: 235, material: 'Медь / M1', source: '' }));
assert.ok(!windingLibraryMaterial.some(row => row[0] === 'Ошибка ввода'), 'winding material accepts a custom/library name');
const tcrTextSource = tcrTool.fn(core.vals(tcrTool, { R1: 100, T1: 20, R2: 111.79, T2: 50, source: 'Метод измерения: четырехпроводное измерение (Кельвина)' }));
assert.ok(!tcrTextSource.some(row => row[0] === 'Ошибка ввода'), 'TCR metadata source accepts free text');
const failedVectors = core.runTests().filter(row => !row[3]);
assert.deepEqual(failedVectors, []);

console.log('Temperature resistance core and metrology tools: PASS');
