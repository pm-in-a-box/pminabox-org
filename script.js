(() => {
  const header = document.getElementById("nav");
  const nav = document.getElementById("primary-nav");
  const toggle = document.querySelector(".nav-toggle");

  const setMenuOpen = (open) => {
    if (!nav || !toggle) return;
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("nav-open", open);
    const label = toggle.querySelector(".sr-only");
    if (label) label.textContent = open ? "Close navigation" : "Open navigation";
  };

  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      setMenuOpen(toggle.getAttribute("aria-expanded") !== "true");
    });

    nav.addEventListener("click", (event) => {
      if (event.target.closest("a")) setMenuOpen(false);
    });

    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        toggle.focus();
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 820) setMenuOpen(false);
    });
  }

  if (header) {
    const updateHeader = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });
  }

  document.querySelectorAll("#year").forEach((year) => {
    year.textContent = String(new Date().getFullYear());
  });

  // Invitation request (/#request and /early-access/#apply). Posts to HubSpot's
  // public form submission endpoint for the form "PM in a Box: early access
  // application". Both ids are public identifiers, not secrets. The field names
  // are the HubSpot contact properties used by APM Help's contact form, and
  // the software values match that form's options exactly.
  const HUBSPOT_PORTAL_ID = "4279861";
  const EARLY_ACCESS_FORM_ID = "033dec63-568c-434b-a9e2-153be4b1046e";
  const SUBMIT_URL =
    "https://api.hsforms.com/submissions/v3/integration/submit/" +
    HUBSPOT_PORTAL_ID + "/" + EARLY_ACCESS_FORM_ID;

  // Only the live site sends. Anywhere else (a preview copy, a local server)
  // the form checks the answers and shows the confirmation, but sends nothing.
  const LIVE_HOSTS = ["pm-in-a-box.org", "www.pm-in-a-box.org"];
  const isLive = LIVE_HOSTS.includes(window.location.hostname);

  // The HubSpot form has no field for these answers yet, so they are written
  // as the first lines of the message ("your_message"), which it does have.
  const FOLDED_INTO_MESSAGE = {
    referred_by: "Referred by",
    units_under_management: "Units"
  };
  // THE ONE PLACE TO WIRE: once a field above is added to the HubSpot form as
  // a contact property, put its name here and it is also sent as its own
  // field. Leave empty until then: HubSpot may refuse fields not on the form.
  const OWN_HUBSPOT_FIELDS = [];

  // Turns the form's answers ({ name, value } pairs, empty ones left out)
  // into the fields sent to HubSpot. Kept free of the page so it can be
  // tested on its own (scripts/test-invite-form.mjs).
  const composeFields = (answers, ownFields = OWN_HUBSPOT_FIELDS) => {
    const valueOf = (name) => (answers.find((answer) => answer.name === name) || {}).value || "";
    const lines = [valueOf("referred_by") ? "Request: invitation (referred)" : "Request: waiting list (no referral)"];
    Object.keys(FOLDED_INTO_MESSAGE).forEach((name) => {
      const value = valueOf(name);
      if (value) lines.push(FOLDED_INTO_MESSAGE[name] + ": " + value);
    });
    const note = valueOf("your_message");
    const fields = answers
      .filter((answer) => answer.name !== "your_message")
      .filter((answer) => !(answer.name in FOLDED_INTO_MESSAGE) || ownFields.includes(answer.name))
      .map((answer) => ({ objectTypeId: "0-1", name: answer.name, value: answer.value }));
    fields.push({
      objectTypeId: "0-1",
      name: "your_message",
      value: lines.join("\n") + (note ? "\n\n" + note : "")
    });
    return fields;
  };
  window.pmboxInvite = { composeFields, isLive };

  const form = document.getElementById("apply-form");
  if (form) {
    const submit = form.querySelector("button[type=\"submit\"]");
    const success = document.getElementById("apply-success");
    const successWaitlist = document.getElementById("apply-success-waitlist");
    const failure = document.getElementById("apply-failure");
    const referral = form.querySelector("[name=\"referred_by\"]");
    const trap = form.querySelector(".apply-form__trap input");
    const fields = [...form.querySelectorAll("input[name], select[name], textarea[name]")]
      .filter((field) => field !== trap);

    const messages = {
      firstname: "Enter your first name.",
      lastname: "Enter your last name.",
      company: "Enter your company name.",
      email: "Enter an email address, like name@company.com.",
      phone: "Enter a phone number with 7 to 20 digits.",
      software__c: "Choose your property management software.",
      team_chat_platform: "Choose where your team communicates.",
      team_chat_platform_other: "Tell us which platform your team uses.",
      units_under_management: "Enter the number of units you manage, like 250."
    };

    const setError = (field, problem) => {
      const error = document.getElementById(field.id + "-error");
      if (error) error.textContent = problem;
      if (problem) field.setAttribute("aria-invalid", "true");
      else field.removeAttribute("aria-invalid");
    };

    const check = (field) => {
      const value = field.value.trim();
      let problem = "";
      if (field.required && !value) {
        problem = messages[field.name] || "This field is required.";
      } else if (field.type === "email" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        problem = messages.email;
      } else if (field.type === "tel" && value) {
        const digits = value.replace(/\D/g, "").length;
        if (digits < 7 || digits > 20) problem = messages.phone;
      } else if (field.name === "units_under_management" && value && !/^\d{1,7}$/.test(value.replace(/[,\s]/g, ""))) {
        problem = messages.units_under_management;
      }
      setError(field, problem);
      return !problem;
    };

    const show = (panel) => {
      panel.hidden = false;
      panel.focus();
    };

    fields.forEach((field) => {
      field.addEventListener("blur", () => {
        if (field.value.trim() || field.hasAttribute("aria-invalid")) check(field);
      });
      field.addEventListener("input", () => {
        if (field.hasAttribute("aria-invalid")) check(field);
      });
    });

    // "Which platform?" shows, and is required, only when the team chat
    // answer is "Other". Hidden, it is emptied so that it is never sent.
    const teamChat = document.getElementById("apply-teamchat");
    const teamChatOther = document.getElementById("apply-teamchat-other");
    const teamChatOtherField = document.getElementById("apply-teamchat-other-field");
    const syncTeamChatOther = () => {
      if (!teamChat || !teamChatOther || !teamChatOtherField) return;
      const isOther = teamChat.value === "Other";
      teamChatOtherField.hidden = !isOther;
      teamChatOther.required = isOther;
      if (!isOther) {
        teamChatOther.value = "";
        setError(teamChatOther, "");
      }
    };
    if (teamChat) teamChat.addEventListener("change", syncTeamChatOther);
    syncTeamChatOther();

    // With a referral the button asks for an invitation; without one it puts
    // the person on the waiting list, and says so.
    const isWaitlist = () => !(referral && referral.value.trim());
    const syncButton = () => {
      if (submit) submit.textContent = isWaitlist() ? "Join the waiting list" : "Request an invitation";
    };
    if (referral) referral.addEventListener("input", syncButton);
    syncButton();

    // The button stays disabled in the HTML so that nothing can be sent
    // without this script; without JavaScript the page shows an email fallback.
    if (submit) submit.disabled = false;

    const showDone = (waitlist) => {
      form.hidden = true;
      const panel = (waitlist && successWaitlist) ? successWaitlist : success;
      if (!panel) return;
      if (!isLive) {
        const preview = document.createElement("p");
        preview.className = "apply-status__preview";
        preview.textContent = "Preview copy of the site: nothing was sent.";
        panel.appendChild(preview);
      }
      show(panel);
    };

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (failure) failure.hidden = true;

      const invalid = fields.filter((field) => !check(field));
      if (invalid.length) {
        invalid[0].focus();
        return;
      }

      const waitlist = isWaitlist();

      // A filled hidden field means a bot: thank it and send nothing.
      if (trap && trap.value) {
        showDone(waitlist);
        return;
      }

      const answers = fields
        .filter((field) => field.value.trim() && !field.closest(".apply-form__field[hidden]"))
        .map((field) => ({
          name: field.name,
          value: field.name === "units_under_management"
            ? field.value.replace(/[,\s]/g, "")
            : field.value.trim()
        }));

      // Not the live site: check the answers, send nothing.
      if (!isLive) {
        form.reset();
        syncButton();
        showDone(waitlist);
        return;
      }

      const label = submit ? submit.textContent : "";
      if (submit) {
        submit.disabled = true;
        submit.textContent = "Sending";
      }
      form.setAttribute("aria-busy", "true");

      const context = { pageUri: window.location.href, pageName: document.title };
      const hutk = document.cookie.match(/(?:^|;\s*)hubspotutk=([^;]+)/);
      if (hutk) context.hutk = hutk[1];
      const payload = {
        submittedAt: String(Date.now()),
        fields: composeFields(answers),
        context
      };

      let sent = false;
      let emailRejected = false;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        const response = await fetch(SUBMIT_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timer);
        if (response.ok) {
          sent = true;
        } else {
          const data = await response.json().catch(() => null);
          const errors = (data && Array.isArray(data.errors)) ? data.errors : [];
          emailRejected = errors.some((error) => /EMAIL/.test(error.errorType || ""));
        }
      } catch {
        sent = false;
      }

      form.removeAttribute("aria-busy");
      if (submit) {
        submit.disabled = false;
        submit.textContent = label;
      }

      if (sent) {
        form.reset();
        syncButton();
        showDone(waitlist);
      } else if (emailRejected) {
        const email = form.querySelector("input[type=\"email\"]");
        setError(email, "We could not accept this email address. Please check it or use another one.");
        email.focus();
      } else if (failure) {
        show(failure);
      }
    });
  }
})();
