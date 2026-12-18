"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProposeDeal = void 0;
const settle_1 = require("@civ-clone/core-deal/settle");
const Proposal_1 = require("./Proposal");
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Accept_1 = require("../Proposal/Accept");
const BeforeCarriedOut_1 = require("../Rules/Proposal/BeforeCarriedOut");
const Deal_1 = require("@civ-clone/core-deal/Deal");
const Lapsed_1 = require("../Proposal/Lapsed");
const carryOut_1 = require("@civ-clone/core-deal/carryOut");
// What each proposal is being answered with, how settling that comes out, and the deal it is settled on once it is. Not
//  saved: a meeting ends in the turn it starts.
const claims = new WeakMap();
/**
 * Puts a deal to the other player. Accepted, its terms are carried out before the `Resolved` rules run, so those say
 *  what the answer means, not what is given.
 *
 * It can have no deal, as one in a game saved before there were any has none, and is then like any other proposal.
 */
class ProposeDeal extends Proposal_1.Proposal {
    constructor(deal, by, negotiation, { about = null, manner = 'offer' } = {}, ruleRegistry = RuleRegistry_1.instance) {
        super(by, negotiation, ruleRegistry);
        this._settled = null;
        this._assertBetween(deal);
        this._about = about;
        this._deal = deal;
        this._manner = manner;
        this.addKey('about', 'deal', 'manner', 'settled');
    }
    // Loading a game runs no constructor, so each of these is missing from a proposal saved before it had them.
    about() {
        var _a;
        return (_a = this._about) !== null && _a !== void 0 ? _a : null;
    }
    /** The deal as it was put, with any open terms still open. */
    deal() {
        var _a;
        return (_a = this._deal) !== null && _a !== void 0 ? _a : null;
    }
    manner() {
        var _a;
        return (_a = this._manner) !== null && _a !== void 0 ? _a : 'offer';
    }
    /** The deal that was carried out when this was accepted, with every term said exactly. */
    settled() {
        var _a;
        return (_a = this._settled) !== null && _a !== void 0 ? _a : null;
    }
    /** The Accept it is being answered with, while that is settled and carried out: for a rule that asks a player to pick. */
    answering() {
        var _a;
        const answer = (_a = claims.get(this)) === null || _a === void 0 ? void 0 : _a.answer;
        return answer instanceof Accept_1.default ? answer : null;
    }
    /**
     * Throws if `resolution` can't be its answer: it is another proposal's, or a player's it wasn't put to, or this is
     *  answered or being answered already, or it agrees to a deal that has the player who put this giving something they
     *  didn't put down. With no deal any answer will do, but for one that says which deal it agrees to.
     */
    assertAnswer(resolution) {
        var _a, _b;
        const put = this.deal(), agreed = resolution instanceof Accept_1.default ? resolution.deal() : null;
        if (put === null) {
            if (agreed !== null) {
                throw new TypeError('There is no deal to agree to.');
            }
            return;
        }
        if (resolution.proposal() !== this ||
            !this.for().includes(resolution.by())) {
            throw new TypeError('A deal is answered by the player it was put to.');
        }
        const answer = (_b = (_a = claims.get(this)) === null || _a === void 0 ? void 0 : _a.answer) !== null && _b !== void 0 ? _b : null;
        if (this.resolved() || (answer !== null && answer !== resolution)) {
            throw new TypeError('A deal is answered once.');
        }
        if (agreed === null) {
            return;
        }
        this._assertBetween(agreed);
        const given = (deal) => deal.terms().filter((term) => term.from() === this.by()), offered = given(put);
        if (!given(agreed).every((term) => offered.some((other) => other === term || other.isSameAs(term)))) {
            throw new TypeError('A player gives only what they put down.');
        }
    }
    /** Takes `resolution` as its one answer, before anything is done about it. Throws if it can't be. */
    claim(resolution) {
        this.assertAnswer(resolution);
        if (this.deal() === null || claims.has(this)) {
            return;
        }
        if (this.negotiation().terminated()) {
            throw new TypeError('The meeting is over.');
        }
        if (resolution instanceof Lapsed_1.default) {
            throw new TypeError('Only a deal someone agreed to can lapse.');
        }
        claims.set(this, { answer: resolution, outcome: null, settled: null });
    }
    /**
     * For when something throws before any of the deal is given. If `resolution` was recorded, the deal has lapsed, as the
     *  meeting has its answer. If it wasn't, nothing was answered, and it can be again.
     */
    async abandon(resolution) {
        this._resolution = null;
        if (!this.negotiation().interactions().includes(resolution)) {
            claims.delete(this);
        }
        else if (resolution instanceof Accept_1.default) {
            await super.resolve(this.lapse(resolution));
        }
    }
    /** What to record or resolve in place of `accept`, where its deal can't be carried out. */
    lapse(accept) {
        const lapsed = new Lapsed_1.default(accept.by(), this, this.ruleRegistry());
        claims.set(this, { answer: lapsed, outcome: null, settled: null });
        return lapsed;
    }
    /** Whether `accept` has been settled, and its deal could still be carried out now. */
    isReady(accept) {
        const claim = claims.get(this);
        return (claim !== undefined &&
            claim.answer === accept &&
            claim.settled !== null &&
            (0, settle_1.checkDeal)(claim.settled, this.ruleRegistry(), this) === null);
    }
    /**
     * Makes the deal `accept` agrees to ready to be carried out (`core-deal`'s `settle`), before the answer is recorded.
     *  Answers `null`, or why it can't be. Once for each answer, however often it is asked, and for one answer only. If it
     *  throws, as where a player's client has gone, nothing has been answered and it can be again.
     */
    async settle(accept) {
        var _a, _b;
        this.claim(accept);
        const claim = claims.get(this), deal = (_a = accept.deal()) !== null && _a !== void 0 ? _a : this.deal();
        if (claim === undefined || deal === null) {
            throw new TypeError('There is no deal to settle.');
        }
        // Not before `outcome` is set, as the rules it asks could settle it too.
        (_b = claim.outcome) !== null && _b !== void 0 ? _b : (claim.outcome = Promise.resolve()
            .then(() => (0, settle_1.settle)(deal, this.ruleRegistry(), this))
            .then((outcome) => {
            claim.settled = outcome instanceof Deal_1.default ? outcome : null;
            return outcome;
        }, (error) => {
            claims.delete(this);
            throw error;
        }));
        const outcome = await claim.outcome;
        return outcome instanceof settle_1.DealFailure ? outcome : null;
    }
    /**
     * Accepting carries out what was settled for that answer, if it still can be. If it can't, the resolution is `Lapsed`
     *  and nothing is given. An answer that wasn't settled is settled first, but by then whoever runs the meeting may have
     *  recorded it as accepted: `answer` settles, then records. A deal is answered once.
     *
     * If a rule throws before anything is given, it is `abandon`ed. One that throws as the deal is carried out stops it
     *  there, with what went before already given, and it is still answered.
     */
    resolve(resolution) {
        return this.deal() === null
            ? super.resolve(resolution)
            : this._resolveDeal(resolution);
    }
    async _resolveDeal(resolution) {
        this.claim(resolution);
        if (!(resolution instanceof Accept_1.default)) {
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
            const before = this.ruleRegistry().process(BeforeCarriedOut_1.default, this);
            if (before.length > 0) {
                await Promise.all(before);
                if (!this.isReady(resolution)) {
                    return super.resolve(this.lapse(resolution));
                }
            }
        }
        catch (error) {
            if (first) {
                await this.abandon(resolution);
            }
            throw error;
        }
        this._settled = claims.get(this).settled;
        await (0, carryOut_1.carryOut)(this._settled, this.ruleRegistry(), this);
        return super.resolve(resolution);
    }
    _assertBetween(deal) {
        if (deal !== null && !this.isBetween(...deal.players())) {
            throw new TypeError("The deal isn't between the negotiation's two players.");
        }
    }
}
exports.ProposeDeal = ProposeDeal;
exports.default = ProposeDeal;
//# sourceMappingURL=ProposeDeal.js.map