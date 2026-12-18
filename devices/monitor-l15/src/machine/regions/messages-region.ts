import { machineSetup } from "../machine-setup.js";

/**
 * The `messages` region (MS01 to MS05): the set of active messages. The
 * regions that own a condition add and remove their messages (MS06); this
 * region never evaluates conditions itself. MS05 (clearing at power off) is
 * done by the power-off actions of the top level. The texts are not kept here:
 * the view resolves them from the i18n catalogue (MS07).
 */
export const messagesRegion = machineSetup.createStateConfig({
  initial: "active",
  states: {
    active: {
      on: {
        "msg.add": { actions: "addMessage" },
        "msg.remove": { actions: "removeMessage" },
        "timer.msg": { actions: "expireMessage" },
      },
    },
  },
});
