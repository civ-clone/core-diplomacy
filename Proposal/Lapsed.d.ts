import Resolution from './Resolution';
/**
 * A deal was accepted but couldn't be carried out, so nothing was. It is neither an `Accept` nor a `Decline`, and no
 *  rule for answers hears of it (`Resolved`, `Accepted`, `Declined`), as any of them could take it for a refusal.
 */
export declare class Lapsed extends Resolution {}
export default Lapsed;
