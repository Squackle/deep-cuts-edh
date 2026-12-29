// Loans, credit and the way a company goes under. Money is in $k.
// Lenders size loans the way real ones do: on what your buildings are worth (loan to value),
// on what they cost while they're being built, and on whether rent covers the payments (DSCR).
import { heightLimit, rateCycle } from './city.mjs';
import { floorsOf } from './units.mjs';
export const STRIKES = 3;
// Investors put in this much cash at the start. It is equity, not a loan.
export const EQUITY = 250000;
// Kept for older callers: a new company owes nothing.
export const LOAN = 0;
// What a stabilized tower sells for: a year of its net rent over the cap rate.
export const CAP_RATE = .0575;
// Buyers pay less when rates are high: the cap rate moves with half the interest cycle.
export const capRate = state => CAP_RATE + 6 * rateCycle(state);
// An equity partner puts in cash for a share of net rent, and can be bought out at 1.5×.
export const PARTNER = { amount: 100000, share: .1, most: 3, buyout: 1.5, credit: 40 };
// A refinance is sized on one tower: up to 65% of its value, with its own rent covering payments 1.2×.

// Five loans, each taken and repaid whole, sized for downtown projects of $100M to $1B. rate is yearly; months is when the balance falls due;
// amort is the months a payment schedule runs (0 = interest only). needs: what the bank wants to see.
export const LOANS = {
  small: { name: 'Bank loan', icon: 'cash', amount: 30000, rate: .085, months: 36, amort: 36, credit: 30, ltv: .65 },
  build: { name: 'Construction loan', icon: 'crane', amount: 150000, rate: .075, months: 48, amort: 0, credit: 45, ltv: .65, needs: 'building' },
  mortgage: { name: 'Mortgage', icon: 'home', amount: 200000, rate: .0625, months: 120, amort: 300, credit: 55, ltv: .65, dscr: 1.2, needs: 'stable', fixed: true },
  tower: { name: 'Tower mortgage', icon: 'tower', amount: 500000, rate: .06, months: 120, amort: 360, credit: 65, ltv: .65, dscr: 1.2, needs: 'stable2', fixed: true },
  bond: { name: 'Bond', icon: 'bank', amount: 1500000, rate: .0575, months: 120, amort: 0, credit: 80, ltv: .6, dscr: 1.35, needs: 'stable3', fixed: true },
};
// Sized per tower from the towers list, not offered as a fixed amount.
export const REFI = { name: 'Refinance', icon: 'swap', rate: .0625, months: 120, amort: 300, credit: 50, ltv: .65, dscr: 1.2, fixed: true };
const productOf = loan => LOANS[loan?.kind] ?? (loan?.kind === 'refi' ? REFI : null);

export function newFinance() {
  return { credit: 60, missed: 0, history: [] };
}

const spread = state => (70 - state.finance.credit) * .0004;

// Monthly interest on a floating loan (or a new one at today's terms). Fixed loans keep the rate they were signed at.
export function interestRate(state, loan = null) {
  if (loan?.fixed) return loan.fixed / 12;
  const base = productOf(loan)?.rate ?? LOANS.build.rate;
  return Math.max(.002, (base + spread(state) + (loan?.penalty ?? 0)) / 12 + rateCycle(state));
}

export const loansOf = state => state.loans ?? [];
export const totalDebt = state => loansOf(state).reduce((sum, loan) => sum + loan.balance, 0);

function payment(state, loan) {
  const rate = interestRate(state, loan);
  const interest = Math.ceil(loan.balance * rate);
  if (!loan.amort) return { principal: 0, interest };
  const left = Math.max(1, loan.amort - (state.month - loan.taken));
  const level = rate ? loan.balance * rate / (1 - (1 + rate) ** -left) : loan.balance / left;
  return { principal: Math.min(loan.balance, Math.max(0, Math.ceil(level - loan.balance * rate))), interest };
}

export function loanPayment(state, extra = null, without = []) {
  return [...loansOf(state).filter(loan => !without.includes(loan)), ...(extra ? [extra] : [])].reduce((sum, loan) => {
    const due = payment(state, loan);
    return { principal: sum.principal + due.principal, interest: sum.interest + due.interest };
  }, { principal: 0, interest: 0 });
}

// The bank's view of what it lends against. Pass towerUse and towerCosts in to avoid a module cycle.
export function appraise(state, id, use, costs) {
  const property = state.holdings[id];
  const basis = property.basis ?? 0;
  const noi = use.rent - costs;
  const earning = stabilized(property) || (property.reno && state.month >= property.reno.ready);
  if (!earning) return { basis, value: basis, noi };
  // A finished building is worth its income. Below 60% of what it cost, the bank still counts the land and shell.
  return { basis, value: Math.max(Math.round(basis * .6), Math.round(noi * 12 / capRate(state))), noi };
}

// Finished, nothing left to build, and at least 85% of its floor space leased.
export function stabilized(property) {
  if (!property?.footprint) return false;
  const built = property.built ?? property.floors.length;
  if (!built || built < property.floors.length) return false;
  const leased = floorsOf(property, item => item.tenant);
  return leased / built >= .85 - 1e-9;
}

// A tower still going up, or one with room for more floors.
export function building(property, month, limit = Infinity) {
  return Boolean(property?.footprint && ((property.ready ?? 0) > month ||
    (property.built ?? property.floors.length) < property.floors.length || property.floors.length < limit));
}

// A long-term loan pays off construction loans, and loans due within a year, the way a takeout
// or refinance does.
function takeout(state, kind, size = null) {
  const product = LOANS[kind] ?? REFI;
  if (!product.dscr) return [];
  let room = size ?? product.amount;
  const paid = [];
  for (const loan of loansOf(state).filter(item => item.kind === 'build' || item.due - state.month <= 12)) {
    if (loan.balance > room) continue;
    room -= loan.balance;
    paid.push(loan);
  }
  return paid;
}

// book: { value, noi } for the whole company, from sandbox's portfolio().
// A refinance passes kind 'refi' and sizing { amount, tower, value, noi } for one tower.
export function quoteLoan(state, kind, book, sizing = null) {
  const product = kind === 'refi' ? REFI : LOANS[kind];
  if (!product) return { reason: 'Choose a loan', amount: 0 };
  if (state.over) return { reason: 'The bank has closed your account', amount: 0 };
  const amount = sizing?.amount ?? product.amount;
  if (kind === 'refi' && amount < 10000) return { reason: 'Too little value to borrow against', amount };
  if (kind === 'refi' && loansOf(state).some(loan => loan.tower === sizing.tower)) return { reason: 'Already refinanced', amount };
  const towers = Object.values(state.holdings).filter(property => property.footprint);
  const ids = Object.keys(state.holdings).filter(id => state.holdings[id].footprint);
  if (state.finance.missed) return { reason: 'Catch up on missed payments first', amount };
  if (state.finance.credit < product.credit) return { reason: `Needs credit ${product.credit}`, amount };
  if (product.needs === 'building' && !ids.some(id => building(state.holdings[id], state.month, heightLimit(state, id)))) return { reason: 'Only for a tower with floors to build', amount };
  if (product.needs === 'stable' && !towers.some(stabilized)) return { reason: 'Needs a finished tower 85% leased', amount };
  if (product.needs === 'stable2' && towers.filter(stabilized).length < 2) return { reason: 'Needs two finished towers 85% leased', amount };
  if (product.needs === 'stable3' && towers.filter(stabilized).length < 3) return { reason: 'Needs three finished towers 85% leased', amount };
  const paid = takeout(state, kind, amount);
  const debt = totalDebt(state) + amount - paid.reduce((sum, loan) => sum + loan.balance, 0);
  // A construction loan is sized on the finished project's cost, so what it pays for counts too.
  const collateral = book.value + (product.needs === 'building' ? amount : 0);
  if (debt > product.ltv * collateral) return { reason: `Loans would top ${Math.round(product.ltv * 100)}% of what you own`, amount };
  if (product.dscr) {
    const service = loanPayment(state, newLoan(state, kind, amount), paid);
    const due = service.principal + service.interest;
    if (book.noi < product.dscr * due) return { reason: `Rent must cover payments ${product.dscr}×`, amount };
  }
  return { reason: '', amount };
}

function newLoan(state, kind, amount = null) {
  const product = kind === 'refi' ? REFI : LOANS[kind];
  const loan = { id: `loan-${state.month}-${kind}-${loansOf(state).length}`, kind, balance: amount ?? product.amount, taken: state.month,
    due: state.month + product.months, amort: product.amort };
  if (product.fixed) loan.fixed = Math.round((product.rate + spread(state) + rateCycle(state) * 12) * 10000) / 10000;
  return loan;
}

export function takeLoan(state, kind, book, sizing = null) {
  const quote = quoteLoan(state, kind, book, sizing);
  if (quote.reason) return { ok: false, ...quote };
  const product = kind === 'refi' ? REFI : LOANS[kind];
  state.loans ??= [];
  const paid = takeout(state, kind, quote.amount);
  const payoff = paid.reduce((sum, item) => sum + item.balance, 0);
  const loan = newLoan(state, kind, quote.amount);
  if (sizing?.tower) loan.tower = sizing.tower;
  state.loans = [...loansOf(state).filter(item => !paid.includes(item)), loan];
  state.cash += loan.balance - payoff;
  if (product.dscr) state.refinanced = (state.refinanced ?? 0) + 1;
  state.debt = totalDebt(state);
  return { ok: true, amount: loan.balance - payoff, loan, payoff };
}

export function quoteRepay(state, id) {
  const loan = loansOf(state).find(item => item.id === id);
  if (!loan) return { reason: 'No such loan', amount: 0 };
  return state.cash >= loan.balance ? { reason: '', amount: loan.balance } : { reason: 'Insufficient cash', amount: loan.balance };
}

export function repay(state, id) {
  const quote = quoteRepay(state, id);
  if (quote.reason) return { ok: false, ...quote };
  state.cash -= quote.amount;
  state.loans = loansOf(state).filter(loan => loan.id !== id);
  state.debt = totalDebt(state);
  return { ok: true, amount: quote.amount };
}

// The month's principal comes off each loan's balance.
export function payLoans(state) {
  for (const loan of loansOf(state)) loan.balance -= payment(state, loan).principal;
  state.loans = loansOf(state).filter(loan => loan.balance > 0);
  state.debt = totalDebt(state);
}

// Old saves had one loan on a schedule (five years in 1.0, thirty on the real-money line of credit);
// it becomes a bank loan with the same balance and schedule, due when the schedule ends or in ten years.
export function migrateLoans(state, amort = 60) {
  if (Array.isArray(state.loans)) return;
  const debt = Math.max(0, Math.round(state.debt ?? 0));
  const month = state.month ?? 1;
  state.loans = debt ? [{ id: 'loan-old', kind: 'small', balance: debt, taken: month, due: month + Math.min(amort, 120), amort }] : [];
  state.debt = debt;
}

// After the month's bills: credit moves, loans fall due, missed payments count toward foreclosure.
export function settleFinance(state, statement, news, book = null) {
  const finance = state.finance;
  for (const loan of loansOf(state)) {
    if (state.month < loan.due) continue;
    if (state.cash >= loan.balance) {
      state.cash -= loan.balance;
      loan.balance = 0;
      news.push({ text: `${productOf(loan)?.name ?? 'Loan'} repaid` });
    } else {
      // A loan nobody can repay or refinance is extended a year at 2% more, and the bank remembers.
      loan.due = state.month + 12;
      if (!loan.penalty) {
        loan.penalty = .02;
        if (loan.fixed) loan.fixed += .02;
      }
      finance.credit = Math.max(0, finance.credit - 10);
      news.push({ text: `${productOf(loan)?.name ?? 'Loan'} due · extended at +2%`, warn: true });
    }
  }
  state.loans = loansOf(state).filter(loan => loan.balance > 0);
  state.debt = totalDebt(state);
  const leverage = book?.value ? state.debt / book.value : 0;
  if (state.cash < 0) {
    finance.missed++;
    finance.credit = Math.max(0, finance.credit - 15);
    news.push({ text: finance.missed >= STRIKES ? 'Foreclosed' : finance.missed === STRIKES - 1 ? 'Final notice · cash below zero' : 'Payment missed · cash below zero', warn: true });
  } else {
    if (finance.missed) news.push({ text: 'Account back in good standing' });
    finance.missed = 0;
    // Credit is earned by paying on time with debt the buildings can carry, not by borrowing.
    // A month in the red while a tower goes up is normal; carrying more debt than the buildings justify is not.
    const step = leverage > .8 ? -1 : leverage > .65 ? 0 : statement.net >= 0 ? 2 : 1;
    finance.credit = Math.max(0, Math.min(100, finance.credit + step));
  }
  finance.history.push({ month: state.month, cash: Math.round(state.cash), net: statement.net });
  if (finance.history.length > 24) finance.history.shift();
  if (finance.missed >= STRIKES && !state.mode?.relaxed) state.over = { month: state.month, reason: 'foreclosure' };
}

// Largest refinance one tower supports: 65% of its value, and payments its own rent covers 1.2×.
export function refiSize(state, tower) {
  if (!tower?.value || tower.noi <= 0) return 0;
  const rate = (REFI.rate + spread(state)) / 12 + rateCycle(state);
  const constant = rate / (1 - (1 + rate) ** -REFI.amort);
  const byRent = tower.noi / REFI.dscr / constant;
  return Math.floor(Math.min(REFI.ltv * tower.value, byRent) / 5000) * 5000;
}

// Equity partners: cash now for a share of net rent, no payments when rent is thin.
export const partnersOf = state => state.partners ?? [];
export const partnerShare = state => partnersOf(state).reduce((sum, partner) => sum + partner.share, 0);

export function quotePartner(state, project) {
  if (state.over) return { reason: 'The bank has closed your account', amount: 0 };
  if (partnersOf(state).length >= PARTNER.most) return { reason: `${PARTNER.most} partners at most`, amount: PARTNER.amount };
  if (state.finance.credit < PARTNER.credit) return { reason: `Needs credit ${PARTNER.credit}`, amount: PARTNER.amount };
  if (!project) return { reason: 'Only for a tower with floors to build', amount: PARTNER.amount };
  return { reason: '', amount: PARTNER.amount };
}

export function takePartner(state, project) {
  const quote = quotePartner(state, project);
  if (quote.reason) return { ok: false, ...quote };
  state.partners = [...partnersOf(state), { id: `partner-${state.month}-${partnersOf(state).length}`, amount: PARTNER.amount, share: PARTNER.share, taken: state.month }];
  state.cash += PARTNER.amount;
  return { ok: true, amount: PARTNER.amount };
}

export function quoteBuyout(state, id) {
  const partner = partnersOf(state).find(item => item.id === id);
  if (!partner) return { reason: 'No such partner', amount: 0 };
  const amount = Math.round(partner.amount * PARTNER.buyout);
  return { reason: state.cash >= amount ? '' : 'Insufficient cash', amount };
}

export function buyout(state, id) {
  const quote = quoteBuyout(state, id);
  if (quote.reason) return { ok: false, ...quote };
  state.cash -= quote.amount;
  state.partners = partnersOf(state).filter(item => item.id !== id);
  return { ok: true, amount: quote.amount };
}
