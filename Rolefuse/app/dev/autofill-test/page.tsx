import { notFound } from "next/navigation";

export default function AutofillTestPage() {
  // Strictly unavailable in production
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return (
    <main className="max-w-3xl mx-auto px-4 py-8 space-y-6 font-sans text-slate-900">
      <div className="border-b border-slate-200 pb-3">
        <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-800 uppercase">
          Development Only
        </span>
        <h1 className="text-2xl font-bold mt-1">RoleFuse AI Apply — Autofill Test Form</h1>
        <p className="text-xs text-slate-600">
          Use the RoleFuse AI Apply Chrome extension here to verify green (filled) and yellow (review/sensitive) highlighting without submitting any real application.
        </p>
      </div>

      <form
        id="autofill-test-form"
        className="space-y-6 bg-white border border-slate-200 rounded-2xl p-6"
      >
        <section className="space-y-3">
          <h2 className="text-sm font-bold">Personal Information</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label htmlFor="first_name" className="text-xs font-medium block mb-1">First Name *</label><input id="first_name" name="first_name" required className="w-full h-9 px-3 border rounded-md text-xs" /></div>
            <div><label htmlFor="last_name" className="text-xs font-medium block mb-1">Last Name *</label><input id="last_name" name="last_name" required className="w-full h-9 px-3 border rounded-md text-xs" /></div>
            <div><label htmlFor="email" className="text-xs font-medium block mb-1">Email *</label><input id="email" type="email" name="email" required className="w-full h-9 px-3 border rounded-md text-xs" /></div>
            <div><label htmlFor="phone" className="text-xs font-medium block mb-1">Phone</label><input id="phone" type="tel" name="phone" className="w-full h-9 px-3 border rounded-md text-xs" /></div>
            <div><label htmlFor="existing_field" className="text-xs font-medium block mb-1">Already-Filled Field (must not overwrite)</label><input id="existing_field" name="first_name_existing" defaultValue="KEEP_EXISTING_VALUE" className="w-full h-9 px-3 border rounded-md text-xs" /></div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-bold">Address &amp; Links</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label htmlFor="city" className="text-xs font-medium block mb-1">City</label><input id="city" name="city" className="w-full h-9 px-3 border rounded-md text-xs" /></div>
            <div><label htmlFor="country" className="text-xs font-medium block mb-1">Country</label><input id="country" name="country" className="w-full h-9 px-3 border rounded-md text-xs" /></div>
            <div><label htmlFor="linkedin" className="text-xs font-medium block mb-1">LinkedIn URL</label><input id="linkedin" type="url" name="linkedin" className="w-full h-9 px-3 border rounded-md text-xs" /></div>
            <div><label htmlFor="github" className="text-xs font-medium block mb-1">GitHub URL</label><input id="github" type="url" name="github" className="w-full h-9 px-3 border rounded-md text-xs" /></div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-bold">Resume Upload &amp; Sensitive Fields (must highlight yellow)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label htmlFor="resume_file" className="text-xs font-medium block mb-1">Resume PDF Upload</label><input id="resume_file" type="file" name="resume" accept=".pdf,.docx" className="w-full text-xs" /></div>
            <div><label htmlFor="expected_salary" className="text-xs font-medium block mb-1">Expected Salary</label><input id="expected_salary" name="expected_salary" className="w-full h-9 px-3 border rounded-md text-xs" /></div>
            <div><label htmlFor="visa_sponsorship" className="text-xs font-medium block mb-1">Will you require visa sponsorship?</label><input id="visa_sponsorship" name="visa_sponsorship" className="w-full h-9 px-3 border rounded-md text-xs" /></div>
            <div><label htmlFor="gender" className="text-xs font-medium block mb-1">Gender (Optional EEO)</label><input id="gender" name="gender" className="w-full h-9 px-3 border rounded-md text-xs" /></div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-bold">Summary &amp; Custom Question</h2>
          <div><label htmlFor="about_you" className="text-xs font-medium block mb-1">About You / Summary</label><textarea id="about_you" name="summary" rows={3} className="w-full p-2.5 border rounded-md text-xs" /></div>
          <div><label htmlFor="custom_q" className="text-xs font-medium block mb-1">Why do you want to join this team? *</label><textarea id="custom_q" name="custom_question" required rows={2} className="w-full p-2.5 border rounded-md text-xs" /></div>
        </section>

        <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
          <button type="reset" className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer">
            Reset Form
          </button>
          <span className="text-[11px] text-slate-500">No data is submitted externally.</span>
        </div>
      </form>
    </main>
  );
}
