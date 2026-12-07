import { shouldConfirmFormDismissal, shouldConfirmUnsavedNavigation } from './unsaved-form-guard.js';

const shell = document.getElementById('app-shell');

const loginForm = document.getElementById('login-enhanced-form');

loginForm?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented
        || event.composedPath()[0]?.tagName !== 'INPUT') {
        return;
    }

    event.preventDefault();
    loginForm.requestSubmit();
});

const passwordToggleTarget = (button) => {
    const field = button.closest('md-filled-text-field');

    if (field) {
        return field;
    }

    return button.closest('label')?.querySelector('input[type="password"], input[type="text"]');
};

document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-password-toggle]');

    if (!button) {
        return;
    }

    const field = passwordToggleTarget(button);

    if (!field) {
        return;
    }

    const isVisible = field.type === 'text';
    field.type = isVisible ? 'password' : 'text';
    button.setAttribute('aria-label', isVisible ? 'Mostrar senha' : 'Ocultar senha');
    button.setAttribute('aria-pressed', String(!isVisible));
    button.querySelector('[data-password-visible-icon]')?.classList.toggle('hidden', !isVisible);
    button.querySelector('[data-password-hidden-icon]')?.classList.toggle('hidden', isVisible);
});

const syncSelectRequiredAsterisk = (select) => {
    const wrapper = select.closest('[data-select-required]');
    const asterisk = wrapper?.querySelector('[data-select-required-asterisk]');
    const field = select.shadowRoot?.querySelector('md-outlined-field, [part="field"]');
    const label = field?.shadowRoot?.querySelector('[part="label"], .label:not(.hidden), label:not(.hidden)');

    if (!wrapper || !asterisk || !label) {
        return;
    }

    const wrapperRect = wrapper.getBoundingClientRect();
    const labelRect = label.getBoundingClientRect();
    const labelStyle = window.getComputedStyle(label);

    asterisk.style.left = `${labelRect.right - wrapperRect.left + 4}px`;
    asterisk.style.top = `${labelRect.top - wrapperRect.top}px`;
    asterisk.style.fontSize = labelStyle.fontSize;
    asterisk.style.lineHeight = labelStyle.lineHeight;
    asterisk.style.fontWeight = labelStyle.fontWeight;
    asterisk.style.visibility = 'visible';
};

const scheduleSelectRequiredAsterisk = (select) => {
    requestAnimationFrame(() => {
        syncSelectRequiredAsterisk(select);
        window.setTimeout(() => syncSelectRequiredAsterisk(select), 170);
        window.setTimeout(() => syncSelectRequiredAsterisk(select), 500);
    });
};

const scheduleDialogSelectRequiredAsterisks = (dialog) => {
    dialog.querySelectorAll('[data-select-required] md-outlined-select').forEach((select) => {
        scheduleSelectRequiredAsterisk(select);
    });
};

const selectWithRequiredAsterisk = (target) => target instanceof Element
    ? target.closest('md-outlined-select')?.closest('[data-select-required]')?.querySelector('md-outlined-select')
    : null;

document.querySelectorAll('[data-select-required] md-outlined-select').forEach((select) => {
    scheduleSelectRequiredAsterisk(select);
    customElements.whenDefined('md-outlined-select').then(() => scheduleSelectRequiredAsterisk(select));
});

['focusin', 'focusout', 'input', 'change'].forEach((eventName) => {
    document.addEventListener(eventName, (event) => {
        const select = selectWithRequiredAsterisk(event.target);

        if (select) {
            scheduleSelectRequiredAsterisk(select);
        }
    }, true);
});

window.addEventListener('resize', () => {
    document.querySelectorAll('[data-select-required] md-outlined-select').forEach(syncSelectRequiredAsterisk);
});

if (shell) {
    const collapseButton = document.querySelector('[data-sidebar-collapse]');
    const mobileToggle = document.querySelector('[data-sidebar-mobile-toggle]');
    const overlay = document.querySelector('[data-sidebar-overlay]');
    const storedState = localStorage.getItem('app-sidebar-collapsed');

    if (storedState) {
        shell.dataset.sidebarCollapsed = storedState;
        collapseButton?.setAttribute('aria-expanded', storedState === 'true' ? 'false' : 'true');
    }

    const setMobileSidebar = (isOpen) => {
        shell.dataset.mobileSidebarOpen = String(isOpen);
        mobileToggle?.setAttribute('aria-expanded', String(isOpen));
    };

    collapseButton?.addEventListener('click', () => {
        const isCollapsed = shell.dataset.sidebarCollapsed === 'true';
        const nextState = String(!isCollapsed);

        shell.dataset.sidebarCollapsed = nextState;
        collapseButton.setAttribute('aria-expanded', isCollapsed ? 'true' : 'false');
        localStorage.setItem('app-sidebar-collapsed', nextState);
    });

    mobileToggle?.addEventListener('click', () => {
        setMobileSidebar(shell.dataset.mobileSidebarOpen !== 'true');
    });

    overlay?.addEventListener('click', () => setMobileSidebar(false));

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            setMobileSidebar(false);
        }
    });

    document.querySelectorAll('.sidebar-link').forEach((link) => {
        link.addEventListener('click', () => setMobileSidebar(false));
    });
}

const pumpContractTypes = document.querySelectorAll('[data-pump-contract-type]');
const pumpBillingSection = document.querySelector('[data-pump-billing-section]');

if (pumpContractTypes.length && pumpBillingSection) {
    const pumpBillingFields = pumpBillingSection.querySelectorAll('[data-pump-billing-field]');

    const syncPumpBillingSection = () => {
        const selectedType = document.querySelector('[data-pump-contract-type]:checked')?.value;
        const isRental = selectedType === 'aluguel';

        pumpBillingSection.classList.toggle('hidden', !isRental);
        pumpBillingFields.forEach((field) => {
            field.disabled = !isRental;
        });
    };

    pumpContractTypes.forEach((input) => {
        input.addEventListener('change', syncPumpBillingSection);
    });

    syncPumpBillingSection();
}

const confirmDialogOpeners = new WeakMap();

document.addEventListener('click', (event) => {
    const openButton = event.target.closest('[data-confirm-dialog-open]');

    if (openButton) {
        event.preventDefault();
        const dialog = document.getElementById(openButton.dataset.confirmDialogOpen);

        if (dialog instanceof HTMLDialogElement) {
            confirmDialogOpeners.set(dialog, openButton);
            dialog.showModal();
        }

        return;
    }

    const closeButton = event.target.closest('[data-confirm-dialog-close]');

    if (closeButton) {
        closeButton.closest('dialog')?.close();
        return;
    }

    const confirmButton = event.target.closest('[data-confirm-dialog-confirm]');

    if (confirmButton) {
        const dialog = confirmButton.closest('dialog');

        dialog?.dispatchEvent(new CustomEvent('confirm-dialog:confirmed', {
            bubbles: true,
            detail: { id: dialog.id },
        }));
        dialog?.close('confirmed');
    }
});

document.querySelectorAll('[data-confirm-dialog-modal]').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
        if (event.target === dialog) {
            dialog.close();
        }
    });

    dialog.addEventListener('close', () => {
        confirmDialogOpeners.get(dialog)?.focus();
        confirmDialogOpeners.delete(dialog);
    });
});

document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') {
        return;
    }

    const confirmationDialog = document.querySelector('[data-confirm-dialog-modal][open]');

    if (confirmationDialog) {
        event.preventDefault();
        event.stopImmediatePropagation();
        confirmationDialog.close();
    }
});

const unsavedForms = Array.from(document.querySelectorAll('form[data-unsaved-form]'));
const unsavedFormSnapshots = new WeakMap();
let pendingAbandonment = null;
let isSubmittingProtectedForm = false;
let allowsProtectedFormDismissal = false;

const serializeForm = (form) => Array.from(new FormData(form).entries())
    .map(([name, value]) => [name, value instanceof File ? `${value.name}:${value.size}:${value.lastModified}` : value]);

const sameFormData = (first, second) => JSON.stringify(first) === JSON.stringify(second);
const isProtectedFormDirty = (form) => !sameFormData(unsavedFormSnapshots.get(form), serializeForm(form));
const isAnyProtectedFormDirty = () => unsavedForms.some((form) => !sameFormData(unsavedFormSnapshots.get(form), serializeForm(form)));
const isAnyNavigableProtectedFormDirty = () => unsavedForms.some((form) => {
    const dialog = form.closest('dialog');

    return isProtectedFormDirty(form) && (!dialog || dialog.open);
});
const resetUnsavedFormSnapshot = (form) => unsavedFormSnapshots.set(form, serializeForm(form));

unsavedForms.forEach((form) => {
    resetUnsavedFormSnapshot(form);
    form.addEventListener('unsaved-form:reset', () => resetUnsavedFormSnapshot(form));
    form.addEventListener('submit', (event) => {
        queueMicrotask(() => {
            if (!event.defaultPrevented) {
                isSubmittingProtectedForm = true;
            }
        });
    });
});

const abandonmentDialog = document.getElementById('unsaved-form-confirmation');
const openAbandonmentDialog = (action, permitsUnload = false) => {
    pendingAbandonment = { action, permitsUnload };
    abandonmentDialog?.showModal();
};

document.addEventListener('click', (event) => {
    if (allowsProtectedFormDismissal) {
        return;
    }

    if (!isAnyProtectedFormDirty()) {
        return;
    }

    const link = event.target.closest('a[href]');

    if (link && shouldConfirmUnsavedNavigation({
        isDirty: true,
        href: link.href,
        currentHref: window.location.href,
        target: link.target,
        hasModifier: event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0,
        download: link.hasAttribute('download'),
        isConfirmationOpener: link.hasAttribute('data-confirm-dialog-open'),
        isInClosedDialog: !isAnyNavigableProtectedFormDirty(),
    })) {
        event.preventDefault();
        event.stopImmediatePropagation();
        openAbandonmentDialog(() => window.location.assign(link.href), true);
        return;
    }

    const dismissControl = event.target.closest('[data-dialog-close], [data-entity-reset], [data-location-reset]');
    const form = dismissControl?.closest('form[data-unsaved-form]');

    if (form && shouldConfirmFormDismissal({
        isDirty: isProtectedFormDirty(form),
        isAbandonmentDialogOpen: abandonmentDialog?.open,
    })) {
        event.preventDefault();
        event.stopImmediatePropagation();
        openAbandonmentDialog(() => {
            allowsProtectedFormDismissal = true;
            dismissControl.click();
            allowsProtectedFormDismissal = false;
        });
    }

    const dialog = event.target instanceof HTMLDialogElement ? event.target : null;
    const dialogForm = dialog?.querySelector('form[data-unsaved-form]');

    if (dialogForm && shouldConfirmFormDismissal({
        isDirty: isProtectedFormDirty(dialogForm),
        isAbandonmentDialogOpen: abandonmentDialog?.open,
    })) {
        event.preventDefault();
        event.stopImmediatePropagation();
        openAbandonmentDialog(() => dialog.close());
    }
}, true);

document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isAnyProtectedFormDirty()) {
        return;
    }

    const dialog = document.querySelector('[data-dialog-modal][open]');
    const form = dialog?.querySelector('form[data-unsaved-form]');

    if (form && shouldConfirmFormDismissal({
        isDirty: isProtectedFormDirty(form),
        isAbandonmentDialogOpen: abandonmentDialog?.open,
    })) {
        event.preventDefault();
        event.stopImmediatePropagation();
        openAbandonmentDialog(() => dialog.close());
    }
}, true);

abandonmentDialog?.addEventListener('confirm-dialog:confirmed', () => {
    const pendingAction = pendingAbandonment;
    pendingAbandonment = null;
    isSubmittingProtectedForm = pendingAction?.permitsUnload ?? false;
    pendingAction?.action?.();
});

abandonmentDialog?.addEventListener('close', () => {
    pendingAbandonment = null;
});

window.addEventListener('beforeunload', (event) => {
    if (!isSubmittingProtectedForm && isAnyNavigableProtectedFormDirty()) {
        event.preventDefault();
        event.returnValue = '';
    }
});

document.addEventListener('click', (event) => {
    const openButton = event.target.closest('[data-dialog-open]');

    if (openButton) {
        const dialog = document.getElementById(openButton.dataset.dialogOpen);

        if (dialog instanceof HTMLDialogElement) {
            event.preventDefault();
            if (dialog.hasAttribute('data-loan-term-modal')) {
                dialog.loanTermOpener = openButton;
                dialog.querySelector('[data-loan-term-preview]').src = openButton.href;
                dialog.querySelector('[data-loan-term-open]').href = openButton.href;
                const downloadUrl = new URL(openButton.href);
                downloadUrl.searchParams.set('download', '1');
                dialog.querySelector('[data-loan-term-download]').href = downloadUrl.href;
            }
            dialog.showModal();
            scheduleDialogSelectRequiredAsterisks(dialog);
        }
        return;
    }

    const closeButton = event.target.closest('[data-dialog-close]');

    if (closeButton) {
        closeButton.closest('dialog')?.close();
    }
});

document.querySelectorAll('[data-dialog-modal]').forEach((dialog) => {
    if (dialog.hasAttribute('data-loan-term-modal')) {
        dialog.addEventListener('close', () => dialog.loanTermOpener?.focus());
    }
    dialog.addEventListener('click', (event) => {
        if (event.target === dialog) {
            dialog.close();
        }
    });
});

document.querySelectorAll('[data-dialog-auto-open]').forEach((dialog) => {
    if (dialog instanceof HTMLDialogElement) {
        dialog.showModal();
        scheduleDialogSelectRequiredAsterisks(dialog);
    }
});

const locationForm = document.querySelector('[data-location-form]');

if (locationForm) {
    const methodInput = locationForm.querySelector('[data-location-method]');
    const submitLabel = locationForm.querySelector('[data-location-submit-label]');
    const storeAction = locationForm.dataset.locationStoreAction;

    const locationFields = ['nome', 'descricao', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];

    const setLocationField = (name, value = '') => {
        const field = locationForm.querySelector(`[name="${name}"]`);

        if (field) {
            field.value = value;
            field.dispatchEvent(new Event('input', { bubbles: true }));
            field.dispatchEvent(new Event('change', { bubbles: true }));
        }
    };

    const resetLocationForm = () => {
        locationForm.action = storeAction;
        if (methodInput) {
            methodInput.disabled = true;
        }
        locationFields.forEach((field) => setLocationField(field, ''));
        if (submitLabel) {
            submitLabel.textContent = 'Salvar local';
        }
        locationForm.dispatchEvent(new Event('unsaved-form:reset'));
    };

    document.querySelectorAll('[data-location-edit]').forEach((button) => {
        button.addEventListener('click', () => {
            locationForm.action = button.dataset.locationUpdateAction;
            if (methodInput) {
                methodInput.disabled = false;
            }
            locationFields.forEach((field) => setLocationField(field, button.dataset[`location${field.charAt(0).toUpperCase()}${field.slice(1)}`] || ''));
            if (submitLabel) {
                submitLabel.textContent = 'Salvar alterações';
            }
            locationForm.dispatchEvent(new Event('unsaved-form:reset'));
            locationForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
            locationForm.querySelector('[name="nome"]')?.focus();
        });
    });

    locationForm.querySelector('[data-location-reset]')?.addEventListener('click', resetLocationForm);
}

document.querySelectorAll('[data-entity-form]').forEach((entityForm) => {
    const methodInput = entityForm.querySelector('[data-entity-method]');
    const submitLabel = entityForm.querySelector('[data-entity-submit-label]');
    const storeAction = entityForm.dataset.entityStoreAction;
    const fields = (entityForm.dataset.entityFields || '').split(',').filter(Boolean);

    const setField = (name, value = '') => {
        const field = entityForm.querySelector(`[name="${name}"]`);

        if (field) {
            field.value = value;
            field.dispatchEvent(new Event('input', { bubbles: true }));
            field.dispatchEvent(new Event('change', { bubbles: true }));
        }
    };

    const resetForm = () => {
        entityForm.action = storeAction;
        methodInput?.setAttribute('disabled', '');
        fields.forEach((field) => setField(field));
        if (submitLabel) {
            submitLabel.textContent = `Salvar ${entityForm.closest('dialog')?.dataset.entityLabel || 'item'}`;
        }
        entityForm.dispatchEvent(new Event('unsaved-form:reset'));
    };

    entityForm.closest('dialog')?.querySelectorAll('[data-entity-edit]').forEach((button) => {
        button.addEventListener('click', () => {
            entityForm.action = button.dataset.entityUpdateAction;
            methodInput?.removeAttribute('disabled');
            fields.forEach((field) => setField(field, button.dataset[`entity${field.charAt(0).toUpperCase()}${field.slice(1)}`] || ''));
            if (submitLabel) {
                submitLabel.textContent = 'Salvar alterações';
            }
            entityForm.dispatchEvent(new Event('unsaved-form:reset'));
            entityForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
            entityForm.querySelector('[name="nome"]')?.focus();
        });
    });

    entityForm.querySelector('[data-entity-reset]')?.addEventListener('click', resetForm);
});

const digitsOnly = (value, length) => value.replace(/\D/g, '').slice(0, length);
const formatCpf = (value) => digitsOnly(value, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
const formatPhone = (value) => {
    const digits = digitsOnly(value, 11);
    return digits.replace(/^(\d{2})(\d)/, '($1) $2')
        .replace(digits.length <= 10 ? /(\d{4})(\d{1,4})$/ : /(\d{5})(\d{1,4})$/, '$1-$2');
};
const formatCep = (value) => digitsOnly(value, 8).replace(/(\d{5})(\d)/, '$1-$2');
const formatCurrencyBrl = (value) => {
    if (!value.includes('R$') && /^\d+[.,]\d{1,2}$/.test(value)) {
        return `R$ ${Number(value.replace(',', '.')).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    const cents = digitsOnly(value, 12);

    if (cents === '') {
        return '';
    }

    return `R$ ${(Number(cents) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const maskFormatters = { cpf: formatCpf, phone: formatPhone, cep: formatCep, 'currency-brl': formatCurrencyBrl };

document.querySelectorAll('[data-mask]').forEach((input) => {
    const formatter = maskFormatters[input.dataset.mask];

    if (!formatter) {
        return;
    }

    input.value = formatter(input.value);
    input.addEventListener('input', () => {
        input.value = formatter(input.value);
    });
});

document.querySelectorAll('[data-cep-input]').forEach((input) => {
    const form = input.closest('form');
    const feedback = input.parentElement?.querySelector('[data-cep-feedback]');
    let requestedCep = '';

    input.addEventListener('blur', async () => {
        const cep = digitsOnly(input.value, 8);

        if (cep.length !== 8 || cep === requestedCep) {
            return;
        }

        requestedCep = cep;
        feedback.textContent = 'Consultando CEP...';

        try {
            const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
            const address = await response.json();

            if (!response.ok || address.erro) {
                feedback.textContent = 'CEP não encontrado. Preencha o endereço manualmente.';
                return;
            }

            const setValue = (name, value) => {
                const field = form?.querySelector(`[name="${name}"]`);

                if (field && value) {
                    field.value = value;
                    field.dispatchEvent(new Event('change', { bubbles: true }));
                }
            };

            setValue('logradouro', address.logradouro);
            setValue('bairro', address.bairro);
            setValue('cidade', address.localidade);
            setValue('uf', address.uf);
            feedback.textContent = 'Endereço preenchido pelo CEP.';
        } catch {
            feedback.textContent = 'Não foi possível consultar o CEP. Preencha o endereço manualmente.';
        }
    });
});

const attendanceForm = document.querySelector('[data-attendance-form]');
const attendanceStatusSelect = document.querySelector('[data-attendance-status-select]');
const attendanceClinicalFields = document.querySelector('[data-attendance-clinical-fields]');

if (attendanceStatusSelect && attendanceClinicalFields) {
    const syncAttendanceClinicalFields = () => {
        const selectedStatus = attendanceStatusSelect.value
            || attendanceStatusSelect.querySelector('md-select-option[selected]')?.getAttribute('value')
            || attendanceStatusSelect.dataset.initialStatus;

        attendanceClinicalFields.classList.toggle('hidden', selectedStatus !== 'realizado');
    };

    attendanceStatusSelect.addEventListener('change', syncAttendanceClinicalFields);
    syncAttendanceClinicalFields();
}

if (attendanceForm) {
    const beneficiarySelect = attendanceForm.querySelector('[data-attendance-beneficiary]');
    const childSelect = attendanceForm.querySelector('[data-attendance-child]');

    const selectedValue = (select) => select?.value
        || select?.querySelector('md-select-option[selected]')?.getAttribute('value')
        || '';

    const setChildOptions = (children, selectedChild = '') => {
        if (!childSelect) return;

        const options = children.map((child) => {
            const option = document.createElement('md-select-option');
            option.value = child.value;
            if (String(child.value) === String(selectedChild)) option.setAttribute('selected', '');

            const headline = document.createElement('div');
            headline.slot = 'headline';
            headline.className = 'text-sm font-normal leading-5 text-[#111827]';
            headline.style.fontFamily = 'Instrument Sans, ui-sans-serif, system-ui, sans-serif';
            headline.textContent = child.label;
            option.append(headline);

            return option;
        });

        childSelect.replaceChildren(...options);
    };

    const loadChildren = async (preserveSelection = false) => {
        const beneficiaryId = selectedValue(beneficiarySelect);
        const selectedChild = preserveSelection ? childSelect?.dataset.initialChild || selectedValue(childSelect) : '';

        if (!beneficiaryId) {
            setChildOptions([], '');
            return;
        }

        try {
            const response = await fetch(attendanceForm.dataset.childrenEndpoint.replace('__beneficiary__', beneficiaryId));
            setChildOptions(response.ok ? await response.json() : [], selectedChild);
        } catch {
            setChildOptions([], '');
        }
    };

    beneficiarySelect?.addEventListener('change', () => loadChildren(false));
    loadChildren(true);
}

const confirmationDialog = document.getElementById('attendance-finalize-confirmation');
const attendanceSubmissionForm = document.querySelector('[data-attendance-form], [data-attendance-continuation-form]');

if (confirmationDialog && attendanceSubmissionForm) {
    let confirmationAccepted = false;

    attendanceSubmissionForm.addEventListener('submit', (event) => {
        const submitter = event.submitter;
        const isFinalSubmission = submitter?.value === 'final';
        const status = attendanceStatusSelect?.value
            || attendanceStatusSelect?.dataset.initialStatus
            || 'em_atendimento';

        if (!isFinalSubmission || confirmationAccepted || (status !== 'realizado' && !attendanceSubmissionForm.matches('[data-attendance-continuation-form]'))) return;

        event.preventDefault();
        confirmationDialog.showModal();
    });

    confirmationDialog.addEventListener('confirm-dialog:confirmed', () => {
        confirmationAccepted = true;
        attendanceSubmissionForm.querySelector('[data-attendance-finalization-confirmation]')?.setAttribute('value', '1');
        const finalButton = attendanceSubmissionForm.querySelector('[data-attendance-final-submit]');
        attendanceSubmissionForm.requestSubmit(finalButton);
    });
}
