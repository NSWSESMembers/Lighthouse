// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { SendSMSModalVM } from './SMSTeamModalVM.js';

describe('SendSMSModalVM message length', () => {
  it('cuts a long prefill to 500 characters and counts against the limit', () => {
    const vm = new SendSMSModalVM({});
    vm.openWithRecipients([], { initialText: 'x'.repeat(800) });
    expect(vm.text()).toHaveLength(500);
    expect(vm.messageLengthInfo()).toBe('500 / 500 characters (4 messages will be sent)');
  });
});
