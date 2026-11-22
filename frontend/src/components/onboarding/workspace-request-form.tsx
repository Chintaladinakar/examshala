'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { FormAlert } from '@/components/auth/auth-ui';
import { DetailList, Panel } from '@/components/app/panel';
import { PageHeader } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { logDeveloperError, serverErrorMessage } from '@/lib/error-handler';
import { StepRail } from './step-rail';
import { useOnboardingSession } from './onboarding-frame';

const INSTITUTION_TYPES = ['Tuition Center', 'School', 'Coaching Institute', 'College', 'Training Center'];
const STUDENT_BANDS = ['1-50', '51-100', '101-250', '251-500', '500+'];
const TEACHER_BANDS = ['1-5', '6-15', '16-30', '31-50', '50+'];
const DELIVERY = [
  { value: 'Offline', label: 'In person' },
  { value: 'Online', label: 'Online' },
  { value: 'Hybrid', label: 'Both' },
];

const STEPS = ['Institution', 'Contact', 'Size', 'Location', 'Review'];
const DESCRIPTION_LIMIT = 300;

type Form = {
  name: string;
  institutionType: string;
  description: string;
  contactName: string;
  phone: string;
  altPhone: string;
  email: string;
  studentsCount: string;
  teachersCount: string;
  academicType: string;
  country: string;
  state: string;
  city: string;
  address: string;
  website: string;
};

type Errors = Partial<Record<keyof Form, string>>;

function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Fields the server rejects the request without, per step. */
function validate(step: number, form: Form): Errors {
  const errors: Errors = {};
  if (step === 1) {
    if (!form.name.trim()) errors.name = 'Enter the name of the institution.';
  }
  if (step === 2) {
    if (!form.contactName.trim()) errors.contactName = 'Enter who we should contact.';
    if (!form.phone.trim()) errors.phone = 'Enter a phone number we can reach you on.';
    if (!form.email.trim()) errors.email = 'Enter an email address.';
    else if (!looksLikeEmail(form.email.trim())) errors.email = 'Enter a valid email address, like office@school.edu.';
  }
  if (step === 4) {
    if (!form.country.trim()) errors.country = 'Enter the country.';
    if (!form.state.trim()) errors.state = 'Enter the state.';
    if (!form.city.trim()) errors.city = 'Enter the city.';
    if (!form.address.trim()) errors.address = 'Enter the street address.';
  }
  return errors;
}

/**
 * Requesting a workspace: the journey for someone starting an institution on
 * EDUsphere. A platform admin reviews the request; approval makes the
 * requester the principal of the new workspace.
 *
 * Served at /workspace/request; /workspace/create redirects here.
 */
export function WorkspaceRequestForm() {
  const router = useRouter();
  const session = useOnboardingSession();

  const [step, setStep] = React.useState(1);
  const [submitting, setSubmitting] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Errors>({});
  const [form, setForm] = React.useState<Form>({
    name: '',
    institutionType: INSTITUTION_TYPES[0],
    description: '',
    contactName: session.name,
    phone: '',
    altPhone: '',
    email: session.email,
    studentsCount: STUDENT_BANDS[0],
    teachersCount: TEACHER_BANDS[0],
    academicType: DELIVERY[0].value,
    country: 'India',
    state: '',
    city: '',
    address: '',
    website: '',
  });

  const set = <K extends keyof Form>(key: K) => (value: Form[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  function next() {
    const found = validate(step, form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setStep((s) => Math.min(s + 1, STEPS.length));
  }

  async function submit() {
    // Re-check every gated step: a field can be cleared after passing it once.
    const found = { ...validate(1, form), ...validate(2, form), ...validate(4, form) };
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setStep(found.name ? 1 : found.contactName || found.phone || found.email ? 2 : 4);
      return;
    }
    setServerError(null);
    setSubmitting(true);
    try {
      await api.post('/api/principal/workspace-request', {
        name: form.name.trim(),
        institutionType: form.institutionType,
        description: form.description.trim(),
        contactName: form.contactName.trim(),
        phone: form.phone.trim(),
        altPhone: form.altPhone.trim(),
        email: form.email.trim(),
        studentsCount: form.studentsCount,
        teachersCount: form.teachersCount,
        academicType: form.academicType,
        country: form.country.trim(),
        state: form.state.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        website: form.website.trim(),
      });
      toast.success('Request sent for review');
      router.replace('/workspace/status');
    } catch (err) {
      logDeveloperError(err, { action: 'create', feature: 'workspace-request' });
      setServerError(serverErrorMessage(err, 'create'));
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        back={{ href: '/workspace/onboarding', label: 'Back to options' }}
        title="Start an institution"
        description="Tell us about the institution. A platform administrator reviews every request before a workspace opens."
      />

      <StepRail current={step} total={STEPS.length} label={STEPS[step - 1]} className="mb-6" />

      {serverError && <FormAlert>{serverError}</FormAlert>}

      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (step < STEPS.length) next();
            else void submit();
          }}
        >
          {step === 1 && (
            <FieldGroup>
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor="name">Institution name</FieldLabel>
                <Input
                  id="name"
                  value={form.name}
                  autoFocus
                  onChange={(e) => set('name')(e.target.value)}
                  placeholder="Sunrise Coaching Institute"
                  aria-invalid={!!errors.name}
                  className="h-10"
                />
                {errors.name && <FieldError>{errors.name}</FieldError>}
              </Field>

              <Field>
                <FieldLabel htmlFor="institutionType">Type</FieldLabel>
                <NativeSelect
                  id="institutionType"
                  value={form.institutionType}
                  onChange={(e) => set('institutionType')(e.target.value)}
                  className="w-full [&_select]:h-10"
                >
                  {INSTITUTION_TYPES.map((t) => (
                    <NativeSelectOption key={t} value={t}>
                      {t}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>

              <Field>
                <FieldLabel htmlFor="description">What the institution does (optional)</FieldLabel>
                <Textarea
                  id="description"
                  value={form.description}
                  maxLength={DESCRIPTION_LIMIT}
                  onChange={(e) => set('description')(e.target.value)}
                  placeholder="Classes, streams, exam boards you prepare for."
                  className="min-h-24"
                />
                <FieldDescription className="tabular">
                  {form.description.length} of {DESCRIPTION_LIMIT} characters
                </FieldDescription>
              </Field>
            </FieldGroup>
          )}

          {step === 2 && (
            <FieldGroup>
              <Field data-invalid={!!errors.contactName}>
                <FieldLabel htmlFor="contactName">Contact person</FieldLabel>
                <Input
                  id="contactName"
                  value={form.contactName}
                  autoFocus
                  onChange={(e) => set('contactName')(e.target.value)}
                  placeholder="Who we should speak to"
                  aria-invalid={!!errors.contactName}
                  className="h-10"
                />
                {errors.contactName && <FieldError>{errors.contactName}</FieldError>}
              </Field>

              <Field data-invalid={!!errors.email}>
                <FieldLabel htmlFor="contactEmail">Email</FieldLabel>
                <Input
                  id="contactEmail"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => set('email')(e.target.value)}
                  placeholder="office@school.edu"
                  aria-invalid={!!errors.email}
                  className="h-10"
                />
                <FieldDescription>We send the decision on this request here.</FieldDescription>
                {errors.email && <FieldError>{errors.email}</FieldError>}
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field data-invalid={!!errors.phone}>
                  <FieldLabel htmlFor="phone">Phone</FieldLabel>
                  <Input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    value={form.phone}
                    onChange={(e) => set('phone')(e.target.value)}
                    placeholder="+91 98765 43210"
                    aria-invalid={!!errors.phone}
                    className="h-10"
                  />
                  {errors.phone && <FieldError>{errors.phone}</FieldError>}
                </Field>
                <Field>
                  <FieldLabel htmlFor="altPhone">Another phone (optional)</FieldLabel>
                  <Input
                    id="altPhone"
                    type="tel"
                    inputMode="tel"
                    value={form.altPhone}
                    onChange={(e) => set('altPhone')(e.target.value)}
                    className="h-10"
                  />
                </Field>
              </div>
            </FieldGroup>
          )}

          {step === 3 && (
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="studentsCount">Students you expect</FieldLabel>
                <NativeSelect
                  id="studentsCount"
                  value={form.studentsCount}
                  onChange={(e) => set('studentsCount')(e.target.value)}
                  className="w-full [&_select]:h-10"
                >
                  {STUDENT_BANDS.map((b) => (
                    <NativeSelectOption key={b} value={b}>
                      {b} students
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>

              <Field>
                <FieldLabel htmlFor="teachersCount">Teachers you expect</FieldLabel>
                <NativeSelect
                  id="teachersCount"
                  value={form.teachersCount}
                  onChange={(e) => set('teachersCount')(e.target.value)}
                  className="w-full [&_select]:h-10"
                >
                  {TEACHER_BANDS.map((b) => (
                    <NativeSelectOption key={b} value={b}>
                      {b} teachers
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>

              <Field>
                <FieldLabel htmlFor="academicType">How you teach</FieldLabel>
                <NativeSelect
                  id="academicType"
                  value={form.academicType}
                  onChange={(e) => set('academicType')(e.target.value)}
                  className="w-full [&_select]:h-10"
                >
                  {DELIVERY.map((d) => (
                    <NativeSelectOption key={d.value} value={d.value}>
                      {d.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <FieldDescription>Used only to size the workspace. Nothing is charged.</FieldDescription>
              </Field>
            </FieldGroup>
          )}

          {step === 4 && (
            <FieldGroup>
              <Field data-invalid={!!errors.address}>
                <FieldLabel htmlFor="address">Street address</FieldLabel>
                <Input
                  id="address"
                  value={form.address}
                  autoFocus
                  onChange={(e) => set('address')(e.target.value)}
                  placeholder="104 Park Avenue Road, Block B"
                  aria-invalid={!!errors.address}
                  className="h-10"
                />
                {errors.address && <FieldError>{errors.address}</FieldError>}
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field data-invalid={!!errors.city}>
                  <FieldLabel htmlFor="city">City</FieldLabel>
                  <Input
                    id="city"
                    value={form.city}
                    onChange={(e) => set('city')(e.target.value)}
                    placeholder="Pune"
                    aria-invalid={!!errors.city}
                    className="h-10"
                  />
                  {errors.city && <FieldError>{errors.city}</FieldError>}
                </Field>
                <Field data-invalid={!!errors.state}>
                  <FieldLabel htmlFor="state">State</FieldLabel>
                  <Input
                    id="state"
                    value={form.state}
                    onChange={(e) => set('state')(e.target.value)}
                    placeholder="Maharashtra"
                    aria-invalid={!!errors.state}
                    className="h-10"
                  />
                  {errors.state && <FieldError>{errors.state}</FieldError>}
                </Field>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field data-invalid={!!errors.country}>
                  <FieldLabel htmlFor="country">Country</FieldLabel>
                  <Input
                    id="country"
                    value={form.country}
                    onChange={(e) => set('country')(e.target.value)}
                    aria-invalid={!!errors.country}
                    className="h-10"
                  />
                  {errors.country && <FieldError>{errors.country}</FieldError>}
                </Field>
                <Field>
                  <FieldLabel htmlFor="website">Website (optional)</FieldLabel>
                  <Input
                    id="website"
                    inputMode="url"
                    value={form.website}
                    onChange={(e) => set('website')(e.target.value)}
                    placeholder="sunrisecoaching.in"
                    className="h-10"
                  />
                </Field>
              </div>
            </FieldGroup>
          )}

          {step === 5 && (
            <div className="space-y-5">
              <DetailList
                items={[
                  { label: 'Institution', value: form.name },
                  { label: 'Type', value: form.institutionType },
                  ...(form.description ? [{ label: 'About', value: form.description }] : []),
                  { label: 'Contact', value: form.contactName },
                  { label: 'Email', value: form.email },
                  {
                    label: 'Phone',
                    value: form.altPhone ? `${form.phone}, ${form.altPhone}` : form.phone,
                  },
                  { label: 'Size', value: `${form.studentsCount} students, ${form.teachersCount} teachers` },
                  {
                    label: 'Teaching',
                    value: DELIVERY.find((d) => d.value === form.academicType)?.label ?? form.academicType,
                  },
                  { label: 'Address', value: `${form.address}, ${form.city}, ${form.state}, ${form.country}` },
                  ...(form.website ? [{ label: 'Website', value: form.website }] : []),
                ]}
              />
              <p className="text-xs text-muted-foreground">
                EDUsphere opens workspaces for verified institutions only. Once you send this, a platform administrator
                checks the details and you can follow the decision on the request status screen.
              </p>
            </div>
          )}

          <div className="mt-6 flex items-center gap-2 border-t pt-5">
            {step > 1 && (
              <Button type="button" variant="outline" size="lg" onClick={() => setStep((s) => s - 1)} disabled={submitting}>
                <ArrowLeft />
                Back
              </Button>
            )}
            <Button type="submit" size="lg" className="h-10 flex-1" disabled={submitting}>
              {submitting && <Spinner />}
              {step < STEPS.length ? 'Continue' : 'Send request'}
            </Button>
          </div>
        </form>
      </Panel>
    </>
  );
}
