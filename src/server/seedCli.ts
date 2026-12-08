import { resetState } from "./store";

const state = resetState();
console.log(
  `InsureCore seeded: ${state.users.length} users, ${state.products.length} products, ` +
    `${state.policies.length} policies, ${state.claims.length} claims, ${state.settlements.length} settlements.`
);
