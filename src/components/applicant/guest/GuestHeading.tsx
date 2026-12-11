/** The gold of the guest pages' numbers and marks, on ivory and in the dark. */
export const GOLD = 'text-[#a8833f] dark:text-[#d8bd85]';

/** A guest page section's numbered heading: a gold number, the title and a hairline to the edge. */
export function GuestHeading({
  id,
  number,
  children,
}: {
  id: string;
  number: string;
  children: string;
}) {
  return (
    <div className="flex items-baseline gap-2.5 lg:gap-3.5">
      <span className={`text-xs font-semibold lg:text-[13px] ${GOLD}`}>{number}</span>
      <h2 id={id} className="m-0 font-display text-[15px] font-bold lg:text-[22px]">
        {children}
      </h2>
      <span
        aria-hidden="true"
        className="flex-1 -translate-y-1 border-t border-hair lg:-translate-y-1.5"
      />
    </div>
  );
}
