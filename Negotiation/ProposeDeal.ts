import { DealFailure, checkDeal, settle } from '@civ-clone/core-deal/settle';
import { IProposal, Proposal } from './Proposal';
import {
  RuleRegistry,
  instance as ruleRegistryInstance,
} from '@civ-clone/core-rule/RuleRegistry';
import Accept from '../Proposal/Accept';
import BeforeCarriedOut from '../Rules/Proposal/BeforeCarriedOut';
import Deal from '@civ-clone/core-deal/Deal';
import Lapsed from '../Proposal/Lapsed';
import Negotiation from '../Negotiation';
import Player from '@civ-clone/core-player/Player';
import Resolution from '../Proposal/Resolution';
import Term from '@civ-clone/core-deal/Term';
import { carryOut } from '@civ-clone/core-deal/carryOut';

/**
 * How a deal is put, which its terms don't say:
 *
 * - `offer`: it can be refused freely;
 * - `request`: it asks for something for nothing, such as help from an ally;
 * - `demand`: it asks with a threat behind it, and the rule set says what refusing leads to;
 * - `notice`: it needs no agreement, such as ending an alliance. Nothing here acts on that: whoever runs the meeting has
 *   it accepted as it is put.
 */
export type DealManner = 'demand' | 'notice' | 'offer' | 'request';

export interface ProposeDealOptions {
  /** The proposal this is the price of, or a concession for. */
  about?: IProposal | null;
  manner?: DealManner;
}

export interface IProposeDeal extends IProposal {
  abandon(resolution: Resolution): Promise<void>;
  about(): IProposal | null;
  answering(): Accept | null;
  assertAnswer(resolution: Resolution): void;
  claim(resolution: Resolution): void;
  deal(): Deal | null;
  manner(): DealManner;
  isReady(accept: Accept): boolean;
  lapse(accept: Accept): Lapsed;
  settle(accept: Accept): Promise<DealFailure | null>;
  settled(): Deal | null;
}

// What each proposal is being answered with, how settling that comes out, and the deal it is settled on once it is. Not
//  saved: a meeting ends in the turn it starts.
const claims = new WeakMap<
  ProposeDeal,
  {
    answer: Resolution;
    outcome: Promise<Deal | DealFailure> | null;
    settled: Deal | null;
  }
>();

/**
 * Puts a deal to the other player. Accepted, its terms are carried out before the `Resolved` rules run, so those say
 *  what the answer means, not what is given.
 *
 * It can have no deal, as one in a game saved before there were any has none, and is then like any other proposal.
 */
export class ProposeDeal extends Proposal implements IProposeDeal {
  private _about: IProposal | null;
  private _deal: Deal | null;
  private _manner: DealManner;
  private _settled: Deal | null = null;

  constructor(
    deal: Deal | null,
    by: Player,
    negotiation: Negotiation,
    { about = null, manner = 'offer' }: ProposeDealOptions = {},
    ruleRegistry: RuleRegistry = ruleRegistryInstance
  ) {
    super(by, negotiation, ruleRegistry);

    this._assertBetween(deal);

    this._about = about;
    this._deal = deal;
    this._manner = manner;

    this.addKey('about', 'deal', 'manner', 'settled');
  }

  // Loading a game runs no constructor, so each of these is missing from a proposal saved before it had them.
  about(): IProposal | null {
    return this._about ?? null;
  }

  /** The deal as it was put, with any open terms still open. */
  deal(): Deal | null {
    return this._deal ?? null;
  }

  manner(): DealManner {
    return this._manner ?? 'offer';
  }

  /** The deal that was carried out when this was accepted, with every term said exactly. */
  settled(): Deal | null {
    return this._settled ?? null;
  }

  /** The Accept it is being answered with, while that is settled and carried out: for a rule that asks a player to pick. */
  answering(): Accept | null {
    const answer = claims.get(this)?.answer;

    return answer instanceof Accept ? answer : null;
  }

  /**
   * Throws if `resolution` can't be its answer: it is another proposal's, or a player's it wasn't put to, or this is
   *  answered or being answered already, or it agrees to a deal that has the player who put this giving something they
   *  didn't put down. With no deal any answer will do, but for one that says which deal it agrees to.
   */
  assertAnswer(resolution: Resolution): void {
    const put = this.deal(),
      agreed = resolution instanceof Accept ? resolution.deal() : null;

    if (put === null) {
      if (agreed !== null) {
        throw new TypeError('There is no deal to agree to.');
      }

      return;
    }

    if (
      resolution.proposal() !== this ||
      !this.for().includes(resolution.by())
    ) {
      throw new TypeError('A deal is answered by the player it was put to.');
    }

    const answer = claims.get(this)?.answer ?? null;

    if (this.resolved() || (answer !== null && answer !== resolution)) {
      throw new TypeError('A deal is answered once.');
    }

    if (agreed === null) {
      return;
    }

    this._assertBetween(agreed);

    const given = (deal: Deal): Term[] =>
        deal.terms().filter((term) => term.from() === this.by()),
      offered = given(put);

    if (
      !given(agreed).every((term) =>
        offered.some((other) => other === term || other.isSameAs(term))
      )
    ) {
      throw new TypeError('A player gives only what they put down.');
    }
  }

  /** Takes `resolution` as its one answer, before anything is done about it. Throws if it can't be. */
  claim(resolution: Resolution): void {
    this.assertAnswer(resolution);

    if (this.deal() === null || claims.has(this)) {
      return;
    }

    if (this.negotiation().terminated()) {
      throw new TypeError('The meeting is over.');
    }

    if (resolution instanceof Lapsed) {
      throw new TypeError('Only a deal someone agreed to can lapse.');
    }

    claims.set(this, { answer: resolution, outcome: null, settled: null });
  }

  /**
   * For when something throws before any of the deal is given. If `resolution` was recorded, the deal has lapsed, as the
   *  meeting has its answer. If it wasn't, nothing was answered, and it can be again.
   */
  async abandon(resolution: Resolution): Promise<void> {
    this._resolution = null;

    if (!this.negotiation().interactions().includes(resolution)) {
      claims.delete(this);
    } else if (resolution instanceof Accept) {
      await super.resolve(this.lapse(resolution));
    }
  }

  /** What to record or resolve in place of `accept`, where its deal can't be carried out. */
  lapse(accept: Accept): Lapsed {
    const lapsed = new Lapsed(accept.by(), this, this.ruleRegistry());

    claims.set(this, { answer: lapsed, outcome: null, settled: null });

    return lapsed;
  }

  /** Whether `accept` has been settled, and its deal could still be carried out now. */
  isReady(accept: Accept): boolean {
    const claim = claims.get(this);

    return (
      claim !== undefined &&
      claim.answer === accept &&
      claim.settled !== null &&
      checkDeal(claim.settled, this.ruleRegistry(), this) === null
    );
  }

  /**
   * Makes the deal `accept` agrees to ready to be carried out (`core-deal`'s `settle`), before the answer is recorded.
   *  Answers `null`, or why it can't be. Once for each answer, however often it is asked, and for one answer only. If it
   *  throws, as where a player's client has gone, nothing has been answered and it can be again.
   */
  async settle(accept: Accept): Promise<DealFailure | null> {
    this.claim(accept);

    const claim = claims.get(this),
      deal = accept.deal() ?? this.deal();

    if (claim === undefined || deal === null) {
      throw new TypeError('There is no deal to settle.');
    }

    // Not before `outcome` is set, as the rules it asks could settle it too.
    claim.outcome ??= Promise.resolve()
      .then(() => settle(deal, this.ruleRegistry(), this))
      .then(
        (outcome) => {
          claim.settled = outcome instanceof Deal ? outcome : null;

          return outcome;
        },
        (error) => {
          claims.delete(this);

          throw error;
        }
      );

    const outcome = await claim.outcome;

    return outcome instanceof DealFailure ? outcome : null;
  }

  /**
   * Accepting carries out what was settled for that answer, if it still can be. If it can't, the resolution is `Lapsed`
   *  and nothing is given. An answer that wasn't settled is settled first, but by then whoever runs the meeting may have
   *  recorded it as accepted: `answer` settles, then records. A deal is answered once.
   *
   * If a rule throws before anything is given, it is `abandon`ed. One that throws as the deal is carried out stops it
   *  there, with what went before already given, and it is still answered.
   */
  resolve(resolution: Resolution): Promise<void> {
    return this.deal() === null
      ? super.resolve(resolution)
      : this._resolveDeal(resolution);
  }

  private async _resolveDeal(resolution: Resolution): Promise<void> {
    this.claim(resolution);

    if (!(resolution instanceof Accept)) {
      return super.resolve(resolution);
    }

    let first = true;

    // Nothing is waited for between checking a settled deal and giving its first term, unless a rule asks for it, and
    //  then it is checked again: two meetings could otherwise spend the same gold.
    try {
      if (!this.isReady(resolution)) {
        await this.settle(resolution);

        // Another call with this answer may have got here first, and is then the one to finish it.
        first = !this.resolved();
        this.assertAnswer(resolution);

        if (!this.isReady(resolution)) {
          return super.resolve(this.lapse(resolution));
        }
      }

      this._resolution = resolution;

      const before = this.ruleRegistry().process(BeforeCarriedOut, this);

      if (before.length > 0) {
        await Promise.all(before);

        if (!this.isReady(resolution)) {
          return super.resolve(this.lapse(resolution));
        }
      }
    } catch (error) {
      if (first) {
        await this.abandon(resolution);
      }

      throw error;
    }

    this._settled = claims.get(this)!.settled!;

    await carryOut(this._settled, this.ruleRegistry(), this);

    return super.resolve(resolution);
  }

  private _assertBetween(deal: Deal | null): void {
    if (deal !== null && !this.isBetween(...deal.players())) {
      throw new TypeError(
        "The deal isn't between the negotiation's two players."
      );
    }
  }
}

export default ProposeDeal;
