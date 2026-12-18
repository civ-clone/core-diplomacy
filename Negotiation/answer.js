"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.answer = void 0;
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Accept_1 = require("../Proposal/Accept");
const Lapsed_1 = require("../Proposal/Lapsed");
const ProposeDeal_1 = require("./ProposeDeal");
/**
 * Answers a proposal in its meeting: the answer is recorded (`Negotiation#proceed`), then what it does is done
 *  (`Proposal#resolve`). A deal is settled before its Accept is recorded, so one that can't be carried out is recorded
 *  as `Lapsed`, not as accepted. Answers the resolution the proposal ended up with. One that can't be the proposal's
 *  answer throws, with nothing recorded.
 *
 * Whoever runs a meeting should answer with this, rather than calling the two. A deal that lapses after its Accept is
 *  recorded counts as accepted to anything that reads the meeting's answers, such as a rule for when two players may
 *  next meet. With this, that takes a rule that changes what can be given once the Accept is recorded.
 */
const answer = async (resolution, ruleRegistry = RuleRegistry_1.instance) => {
    var _a;
    const proposal = resolution.proposal();
    let recorded = resolution;
    if (proposal instanceof ProposeDeal_1.default) {
        if (proposal.deal() !== null &&
            resolution instanceof Accept_1.default &&
            ((await proposal.settle(resolution)) !== null ||
                !proposal.isReady(resolution))) {
            recorded = new Lapsed_1.default(resolution.by(), proposal, ruleRegistry);
        }
        proposal.assertAnswer(recorded);
    }
    proposal.negotiation().proceed(recorded);
    await proposal.resolve(recorded);
    return (_a = proposal.resolution()) !== null && _a !== void 0 ? _a : recorded;
};
exports.answer = answer;
exports.default = exports.answer;
//# sourceMappingURL=answer.js.map