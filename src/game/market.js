import { COSMETIC, priceOf, tradable } from './cosmetics/catalog.js';

// The player marketplace and sell-backs (v35.5). Shared by the account server (which enforces it)
// and the client (which shows it).
//
// How coins and cosmetics move:
//   Wheels       coins → a cosmetic (duplicates possible). The game's main coin sink.
//   Sell back    a copy → half its price (SELL_RATE), straight from the game. The floor of every
//                item's value, so the market can never sell below it.
//   Marketplace  players list copies at a price they choose between the sell-back value and
//                MAX_MULT × the item's price. The item is held while it's listed. When it sells,
//                the seller gets the price minus MARKET_FEE (a second coin sink, so a wheel spin
//                → market sale chain can't print coins), and the buyer gets the item.
//   Trades       cosmetics for cosmetics between friends, no coins, so the fee can't be dodged.
// Only shop cosmetics (tradable()) can be sold, listed, traded or gifted; earned specials can't.

export const SELL_RATE = 0.5;
export const MARKET_FEE = 0.1;
export const MAX_MULT = 5; // highest listing price, × the item's price
export const MAX_LISTINGS = 10; // a player's live listings
export const LISTING_DAYS = 14; // then an unsold item goes back to its owner
export const MARKET_LEVEL = 3; // level needed to list (keeps throwaway accounts out)

export const sellable = (key) => tradable(COSMETIC[key]) && priceOf(COSMETIC[key]) != null;
export const sellValue = (key) => Math.floor(priceOf(COSMETIC[key]) * SELL_RATE);
export const priceRange = (key) => [sellValue(key), priceOf(COSMETIC[key]) * MAX_MULT];
export const feeOf = (price) => Math.ceil(price * MARKET_FEE);
export const sellerGets = (price) => price - feeOf(price);
