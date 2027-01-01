/* eslint-disable @typescript-eslint/no-this-alias */
import ko from "knockout";

// Call off one tasking with a reason. Opened from the Spotlight `calloff`
// command; submits through the tasking's own status update, same as the
// tasking status dropdown.
export function CallOffModalVM() {
    const self = this;

    self.modalInstance = null;

    self.tasking = ko.observable(null);
    self.reason = ko.observable("");

    self.severalTeams = ko.observable("");

    self.teamLabel = ko.pureComputed(() => {
        if (self.severalTeams()) return self.severalTeams();
        const ts = self.tasking();
        return ts ? (ko.unwrap(ts.team)?.callsign?.() || "") : "";
    });

    self.jobLabel = ko.pureComputed(() => {
        const ts = self.tasking();
        return ts ? (ko.unwrap(ts.job)?.identifier?.() || "") : "";
    });

    self.canSubmit = ko.pureComputed(() =>
        !!self.tasking()?.canCalloff?.() && (self.reason() || "").trim().length > 0
    );

    let sendInstead = null;
    let sent = false;

    // send(reason): replaces the tasking's own status update (see submit)
    self.open = function (tasking, send = null, teams = "") {
        self.severalTeams(teams);
        sendInstead = send;
        sent = false;
        self.tasking(tasking || null);
        self.reason("");
    };

    self.submit = function () {
        if (!self.canSubmit()) return;
        if (sendInstead) {
            if (sent) return;
            sent = true;
            self.modalInstance?.hide();
            sendInstead(self.reason().trim());
            return;
        }
        const ts = self.tasking();
        const option = ts.statusOptions().find(o => o.key === "CallOff");

        ts.onStatusDropdownToggleClick();
        ts.onStatusOptionClick(option);
        ts.callOffReason(self.reason().trim());
        ts.updateTaskingStatus();
        self.modalInstance?.hide();
    };
}
