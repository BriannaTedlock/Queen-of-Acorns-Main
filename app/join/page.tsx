'use client'

import { useState, useRef } from 'react'
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Card } from "@/components/ui/card"
import { Header } from '@/components/Header'
import { Navbar } from '@/components/NavBar'
import Footer from '@/components/Footer'
import Image from 'next/image'
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";

export default function JoinPage() {
    const [loading, setLoading] = useState(false)
    const [turnstileToken, setTurnstileToken] = useState("")
    const [error, setError] = useState("")

    const turnstileRef = useRef<TurnstileInstance>(null)
    const startedAt = useRef(0)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
  e.preventDefault()

  if (loading) return

  if (!turnstileToken) {
    setError("Please complete the security verification.")
    return
  }

  setLoading(true)
  setError("")

  const form = e.currentTarget
  const formData = new FormData(form)

  formData.set("turnstileToken", turnstileToken)
  formData.set("startedAt", String(startedAt.current))
  formData.delete("cf-turnstile-response")

  try {
    const response = await fetch("/api/join", {
      method: "POST",
      body: formData,
    })

    if (response.ok) {
      form.reset()
      window.location.href = "/join-thank-you"
      return
    }

    const result = await response.json().catch(() => ({}))

    setError(
      result.error || "Failed to submit application. Please try again."
    )
  } catch {
    setError("Something went wrong. Please try again.")
  } finally {
    setLoading(false)
    setTurnstileToken("")
    turnstileRef.current?.reset()
  }
}

  return (
    <>
      <Header />
      <Navbar />

      <section className="max-w-3xl mx-auto px-4 py-12">
        <h1 className="text-3xl sm:text-4xl font-bold text-center text-[#6d3b28] mb-4">
          Join Our Team!
        </h1>
        <p className="text-center text-base sm:text-lg text-[#3a2c27] max-w-2xl mx-auto mb-8">
          Contact us to learn more about how you can become a part of the Queen of Acorns mobile bar &amp; event planning family.<br />
          Fill out the form below, and we will get back to you shortly.<br />
          We look forward to meeting you!
        </p>

        {/* Ripped photo under paragraph (matches form width) */}
        <div className="flex justify-center mb-10">
          <Image
            src="/Images/ripped_qoa.png"
            alt="Queen of Acorns team in front of the mobile bar"
            width={1200}
            height={700}
            className="w-full max-w-3xl h-auto object-contain [filter:drop-shadow(0_6px_12px_rgba(0,0,0,0.12))]"
            sizes="(max-width: 768px) 92vw, 48rem"
            priority
          />
        </div>

        <Card className="p-6 sm:p-8 shadow-md bg-white rounded-xl">
          <form
            onSubmit={handleSubmit}
            onFocusCapture={() => {
              if (!startedAt.current) {
                startedAt.current = Date.now()
              }
            }}
            encType="multipart/form-data"
            className="space-y-4"
          >
            
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
            />

          
            <div>
              <Label htmlFor="name">Full Name</Label>
              <Input type="text" id="name" name="name" required />
            </div>
            <div>
              <Label htmlFor="email">Email Address</Label>
              <Input type="email" id="email" name="email" required />
            </div>
            <div>
              <Label htmlFor="phone">Phone Number</Label>
              <Input type="tel" id="phone" name="phone" required />
            </div>
            <div>
              <Label htmlFor="position">Interested Position</Label>
              <select name="position" id="position" required className="w-full p-2 border rounded">
                <option value="">Select a role</option>
                <option value="Bartender">Bartender</option>
                <option value="Management">Management</option>
                <option value="Event Coordinator">Event Coordinator</option>
                <option value="Social Media Coordinator">Social Media Coordinator</option>
                <option value="Cocktail Curator">Cocktail Curator</option>
              </select>
            </div>
            <div>
              <Label htmlFor="resume">Upload Your Resume</Label>
              <Input type="file" id="resume" name="resume" accept=".pdf,.doc,.docx" required />
            </div>
            <div>
              <Label htmlFor="message">Tell us about yourself</Label>
              <Textarea
                id="message"
                name="message"
                rows={5}
                required
                placeholder="Why do you want to work with us?"
              />
            </div>
            <Turnstile
              ref={turnstileRef}
              siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY!}
              onSuccess={(token) => {
                setTurnstileToken(token)
                setError("")
              }}
              onExpire={() => {
                setTurnstileToken("")
              }}
              onError={() => {
                setTurnstileToken("")
                setError("Security verification failed. Please try again.")
              }}
            />

            {error && (
              <p role="alert" className="text-sm text-red-600 text-center">
                {error}
              </p>
            )}

            <Button
              type="submit"
              className="w-full bg-[#a36d48] hover:bg-[#8e5d3c] text-white"
              disabled={loading || !turnstileToken}
            >
              {loading ? "Submitting..." : "Submit Application"}
            </Button>
          </form>
        </Card>

        {/* bottom artwork */}
        <div className="mt-10 pt-8 ">
          <div className="flex justify-center mb-8 overflow-hidden rounded-lg" style={{ clipPath: 'inset(0 0 40px 0)' }}>
            <Image
              src="/Images/swirl_qoa.png"
              alt="" // decorative
              role="presentation"
              width={1200}
              height={600}
              className="w-full max-w-3xl h-auto"
              sizes="(max-width: 768px) 92vw, 48rem"
            />
          </div>
          {/* Medium-width Awards Image with Cropping */}
          <div className="mx-auto max-w-5xl overflow-hidden rounded-xl shadow">
            <Image
              src="/Images/awards_choice.png"
              alt="Queen of Acorns awards and recognitions"
              width={1920}
              height={600}
              // Mobile: show full image (no crop). md+: crop top/bottom to tighten space.
              className="w-full h-auto md:h-56 lg:h-64 object-contain md:object-cover md:object-center"
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 80vw, 960px"
            />
          </div>

        </div>
      </section>

      <Footer />
    </>
  )
}
