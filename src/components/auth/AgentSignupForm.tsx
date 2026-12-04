"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import { signUpAgent } from "@/lib/actions/auth";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { SifenCityPicker } from "@/components/ui/SifenCityPicker";
import { EmailConfirmModal } from "@/components/auth/EmailConfirmModal";
import { copy } from "@/lib/copy";

export function AgentSignupForm() {
  const [state, formAction, pending] = useActionState(signUpAgent, undefined);
  // Controlled so a failed submit (e.g. username/RUC rejected) doesn't wipe
  // everything else already typed. Password left uncontrolled on purpose.
  const [values, setValues] = useState({ fullName: "", username: "", email: "", phone: "", city: "", ruc: "", address: "" });
  const setField = (name: keyof typeof values) => (e: ChangeEvent<HTMLInputElement>) =>
    setValues((prev) => ({ ...prev, [name]: e.target.value }));

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state?.success && <EmailConfirmModal />}
      <Input
        id="fullName"
        name="fullName"
        label={copy.auth.fullName}
        labelClassName="font-display-light text-white/90"
        required
        autoComplete="name"
        value={values.fullName}
        onChange={setField("fullName")}
        error={state?.fieldErrors?.fullName}
        className="bg-white!"
      />
      <Input
        id="username"
        name="username"
        label={copy.auth.username}
        labelClassName="font-display-light text-white/90"
        required
        autoComplete="username"
        placeholder="juan-perez"
        value={values.username}
        onChange={setField("username")}
        error={state?.fieldErrors?.username}
        className="bg-white!"
      />
      <Input
        id="email"
        name="email"
        type="email"
        label={copy.auth.email}
        labelClassName="font-display-light text-white/90"
        required
        autoComplete="email"
        value={values.email}
        onChange={setField("email")}
        error={state?.fieldErrors?.email}
        className="bg-white!"
      />
      <Input
        id="phone"
        name="phone"
        label={copy.auth.phone}
        labelClassName="font-display-light text-white/90"
        required
        autoComplete="tel"
        placeholder="+595 9xx xxx xxx"
        value={values.phone}
        onChange={setField("phone")}
        error={state?.fieldErrors?.phone}
        className="bg-white!"
      />
      <Input
        id="city"
        name="city"
        label={copy.auth.city}
        labelClassName="font-display-light text-white/90"
        required
        autoComplete="address-level2"
        value={values.city}
        onChange={setField("city")}
        error={state?.fieldErrors?.city}
        className="bg-white!"
      />
      <Input
        id="ruc"
        name="ruc"
        label={copy.auth.ruc}
        labelClassName="font-display-light text-white/90"
        required
        placeholder="80012345-6"
        value={values.ruc}
        onChange={setField("ruc")}
        error={state?.fieldErrors?.ruc}
        className="bg-white!"
      />
      <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <p className="font-display-light text-xs text-white/70">
          Datos de facturación: los usamos para emitir tu factura electrónica si contratás un plan.
        </p>
        <Input
          id="address"
          name="address"
          label="Dirección"
          labelClassName="font-display-light text-white/90"
          required
          autoComplete="street-address"
          placeholder="Calle, número, barrio"
          value={values.address}
          onChange={setField("address")}
          error={state?.fieldErrors?.address}
          className="bg-white!"
        />
        <SifenCityPicker
          name="sifenCityId"
          label="Ciudad fiscal"
          labelClassName="font-display-light text-white/90"
          required
          error={state?.fieldErrors?.sifenCityId}
          inputClassName="bg-white!"
        />
      </div>
      <Input
        id="password"
        name="password"
        type="password"
        label={copy.auth.password}
        labelClassName="font-display-light text-white/90"
        required
        autoComplete="new-password"
        error={state?.fieldErrors?.password}
        className="bg-white!"
      />

      {state?.error && !state.fieldErrors && <p className="text-sm text-red-400">{state.error}</p>}

      <Button
        type="submit"
        size="lg"
        disabled={pending}
        className="font-display bg-emerald-500! text-white! hover:bg-emerald-600!"
      >
        {pending ? "Creando cuenta..." : copy.auth.submitAgent}
      </Button>
    </form>
  );
}
